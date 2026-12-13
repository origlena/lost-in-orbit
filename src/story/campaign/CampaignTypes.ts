/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ChapterId as LegacyChapterId } from '../../gameplay/story/StoryTypes';
import type { OriInvestigationSummary } from '../investigation/MysteryBoardTypes';

export type CampaignActId =
  | 'act_1_the_crash'
  | 'act_2_the_lost_expedition'
  | 'act_3_beneath_nova7'
  | 'act_4_the_long_way_home';

export type CampaignChapterId =
  | 'ch01_the_last_descent'
  | 'ch02_awakening'
  | 'ch03_no_way_home'
  | 'ch04_the_silent_signal'
  | 'ch05_outpost_04'
  | 'ch06_dead_frequency'
  | 'ch07_the_crystal_fields'
  | 'ch08_helios_four'
  | 'ch09_echoes_beneath_the_ice'
  | 'ch10_the_frozen_valley'
  | 'ch11_the_frozen_gate'
  | 'ch12_the_subglacial_facility'
  | 'ch13_the_navigation_core'
  | 'ch14_the_ancient'
  | 'ch15_the_last_transmission'
  | 'ch16_a_ship_rebuilt'
  | 'ch17_beyond_the_ice'
  | 'ch18_the_signals_origin'
  | 'ch19_the_final_coordinates'
  | 'ch20_the_long_way_home';

export type CampaignChapterState = 'LOCKED' | 'UNLOCKED' | 'ACTIVE' | 'COMPLETED';

/**
 * Honest classification of gameplay readiness for each of the 20 chapters:
 * - playable: Directly backed by complete playable missions and world interactions in current runtime.
 * - partial_bridge: Anchored to real existing world landmarks/creatures/logs/scanner hooks, awaiting deeper chapter-specific scripting in later stages.
 * - architecture_defined: Fully authored in the 20-chapter campaign graph and progression model, scheduled for dedicated gameplay content in later stages.
 */
export type ChapterImplementationStatus =
  | 'playable'
  | 'partial_bridge'
  | 'architecture_defined';

export type CampaignObjectiveCategory =
  | 'exploration'
  | 'interaction'
  | 'scanning'
  | 'research'
  | 'recovery'
  | 'repair'
  | 'investigation'
  | 'navigation'
  | 'story_evidence'
  | 'cinematic_progression';

export type CampaignObjectiveState =
  | 'LOCKED'
  | 'AVAILABLE'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'FAILED';

export type EvidenceCategory =
  | 'signal'
  | 'expedition'
  | 'research'
  | 'environmental'
  | 'biological'
  | 'navigation';

export type EvidenceInvestigationState =
  | 'UNDISCOVERED'
  | 'RECOVERED'
  | 'ANALYZED'
  | 'CONNECTED';

export type EvidenceContentStatus = 'implemented' | 'deferred_stage_n3';

export interface CampaignActDefinition {
  id: CampaignActId;
  number: 1 | 2 | 3 | 4;
  romanNumeral: 'I' | 'II' | 'III' | 'IV';
  title: string;
  subtitle: string;
  theme: string;
  chapterIds: readonly CampaignChapterId[];
}

export type CampaignEventTrigger =
  | 'cinematic_completed'
  | 'ori_contact_established'
  | 'movement_verified'
  | 'suit_diagnostic_completed'
  | 'spacecraft_inspected'
  | 'resources_gathered'
  | 'item_crafted'
  | 'safe_zone_cycle_completed'
  | 'shelter_built'
  | 'signal_142_detected'
  | 'signal_pattern_recorded'
  | 'outpost_discovered'
  | 'outpost_entered'
  | 'outpost_power_restored'
  | 'outpost_logs_recovered'
  | 'comms_array_repaired'
  | 'comms_array_activated'
  | 'crystal_fields_discovered'
  | 'crystal_formation_scanned'
  | 'research_lab_discovered'
  | 'helios_records_connected'
  | 'frozen_caves_discovered'
  | 'echo_stalker_observed'
  | 'frozen_valley_surveyed'
  | 'sector_b_unlocked'
  | 'drill_gallery_entered'
  | 'complex_access_activated'
  | 'lab_power_restored'
  | 'underground_logs_archived'
  | 'nav_component_recovered'
  | 'signal_receiver_repaired'
  | 'deep_frequency_analyzed'
  | 'lost_nav_core_recovered'
  | 'surface_debrief_completed'
  | 'ancient_encountered'
  | 'nav_archive_decoded'
  | 'propulsion_overhauled'
  | 'propulsion_tested'
  | 'fuel_cells_loaded'
  | 'orbital_comms_synced'
  | 'prelaunch_finale_armed'
  | 'launch_ascent_completed'
  | 'deep_space_systems_checked'
  | 'orbital_signal_isolated'
  | 'course_correction_completed'
  | 'earth_approach_confirmed'
  | 'earth_comms_established'
  | 'earth_return_completed'
  | 'creature_species_scanned'
  | 'landmark_discovered'
  | 'custom_story_flag';

export interface CampaignObjectiveDefinition {
  id: string;
  chapterId: CampaignChapterId;
  title: string;
  description: string;
  category: CampaignObjectiveCategory;
  required: boolean;
  trigger: CampaignEventTrigger;
  targetCount: number;
  /** Optional story flag or specific entity/landmark/evidence ID to match on trigger */
  targetMatchId?: string;
  /** Optional legacy StoryManager mission/objective ID for automatic synchronization */
  legacyMissionId?: string;
  legacyObjectiveId?: string;
  worldEntityId?: string;
  landmarkId?: string;
  requiredEvidenceId?: string;
  oriHintRef?: string;
  guidanceRef?: string;
}

export interface CampaignObjectiveRuntime {
  id: string;
  chapterId: CampaignChapterId;
  state: CampaignObjectiveState;
  currentCount: number;
  targetCount: number;
  completedAt: number | null;
}

export interface ChapterUnlockCondition {
  /** Mandatory predecessor chapters that must be COMPLETED */
  requiredChapterIds: readonly CampaignChapterId[];
  /** Optional mandatory story flags required in addition to prior chapters */
  requiredStoryFlags?: readonly string[];
  /** Human-readable unlock description */
  description: string;
}

export interface ChapterCompletionCondition {
  /** All required main objectives of the chapter must complete */
  requireAllMainObjectives: boolean;
  /** Optional additional mandatory evidence IDs (must come from required actions, never optional-only) */
  requiredEvidenceIds?: readonly string[];
  /** Optional mandatory story flags */
  requiredStoryFlags?: readonly string[];
  /** Human-readable completion summary */
  endingSummary: string;
}

export interface CampaignChapterDefinition {
  id: CampaignChapterId;
  number: number;
  title: string;
  actId: CampaignActId;
  narrativeSummary: string;
  chapterPurpose: readonly string[];
  gameplayScope: readonly string[];
  endingBeat: string;
  implementationStatus: ChapterImplementationStatus;
  introDialogueRef: string;
  completionDialogueRef: string;
  oriDialogueRefs: readonly string[];
  cinematicEventRefs: readonly string[];
  mainObjectives: readonly CampaignObjectiveDefinition[];
  optionalDiscoveries: readonly CampaignObjectiveDefinition[];
  requiredEvidenceIds: readonly string[];
  optionalEvidenceIds: readonly string[];
  landmarkIds: readonly string[];
  gameplaySystemIds: readonly string[];
  codexEntryIds: readonly string[];
  unlockCondition: ChapterUnlockCondition;
  completionCondition: ChapterCompletionCondition;
  previousChapterIds: readonly CampaignChapterId[];
  nextChapterIds: readonly CampaignChapterId[];
  /** Links back to existing playable Chapters 1-5 where applicable */
  legacyChapterId: LegacyChapterId;
  legacyMissionIds: readonly string[];
}

export interface EvidenceRecordDefinition {
  id: string;
  title: string;
  description: string;
  category: EvidenceCategory;
  sourceLocation: string;
  discoveryChapterId: CampaignChapterId;
  relatedChapterIds: readonly CampaignChapterId[];
  relatedEvidenceIds: readonly string[];
  narrativeInterpretation?: string;
  landmarkId?: string;
  codexEntryId?: string;
  legacyJournalId?: string;
  unlockTrigger: CampaignEventTrigger;
  contentStatus: EvidenceContentStatus;
}

export interface EvidenceRuntimeState {
  id: string;
  state: EvidenceInvestigationState;
  discoveredAt: number | null;
  discoveredChapterId: CampaignChapterId | null;
}

export interface CampaignEventPayload {
  trigger: CampaignEventTrigger;
  amount?: number;
  entityId?: string;
  landmarkId?: string;
  evidenceId?: string;
  storyFlag?: string;
  timestamp?: number;
}

export interface SerializedCampaign20State {
  version: 1;
  currentChapterId: CampaignChapterId;
  chapterStates: Partial<Record<CampaignChapterId, CampaignChapterState>>;
  completedChapterIds: CampaignChapterId[];
  introSeenChapterIds: CampaignChapterId[];
  objectiveStates: Record<
    string,
    {
      state: CampaignObjectiveState;
      currentCount: number;
      completedAt: number | null;
    }
  >;
  evidenceStates: Record<
    string,
    {
      state: EvidenceInvestigationState;
      discoveredAt: number | null;
      discoveredChapterId: CampaignChapterId | null;
    }
  >;
  storyFlags: string[];
  recentDiscoveries: string[];
  legacyMapped: boolean;
}

export interface CampaignChapterHudItem {
  id: CampaignChapterId;
  number: number;
  title: string;
  actId: CampaignActId;
  actRoman: 'I' | 'II' | 'III' | 'IV';
  actTitle: string;
  state: CampaignChapterState;
  implementationStatus: ChapterImplementationStatus;
  narrativeSummary: string;
  endingBeat: string;
  unlockDescription: string;
  mainObjectiveCompleted: number;
  mainObjectiveTotal: number;
  optionalDiscoveryCompleted: number;
  optionalDiscoveryTotal: number;
}

export interface CampaignObjectiveHudItem {
  id: string;
  title: string;
  description: string;
  category: CampaignObjectiveCategory;
  required: boolean;
  state: CampaignObjectiveState;
  currentCount: number;
  targetCount: number;
  landmarkId?: string;
}

export interface CampaignChapterFeedback {
  id: number;
  chapterId: CampaignChapterId;
  chapterNumber: number;
  chapterTitle: string;
  actRoman: 'I' | 'II' | 'III' | 'IV';
  kind: 'chapter_started' | 'chapter_completed';
  summary: string;
}

export interface CampaignHudState {
  currentActId: CampaignActId;
  currentActNumber: 1 | 2 | 3 | 4;
  currentActRoman: 'I' | 'II' | 'III' | 'IV';
  currentActTitle: string;
  currentChapterId: CampaignChapterId;
  currentChapterNumber: number;
  currentChapterTitle: string;
  currentChapterSummary: string;
  currentChapterImplementationStatus: ChapterImplementationStatus;
  completedChapterCount: number;
  totalChapterCount: number;
  activeObjectives: CampaignObjectiveHudItem[];
  activePrimaryObjectiveTitle: string | null;
  activePrimaryObjectiveDescription: string | null;
  mainObjectivesCompleted: number;
  mainObjectivesTotal: number;
  unlockedEvidenceCount: number;
  totalEvidenceCount: number;
  campaignCompleted: boolean;
  recentFeedback: CampaignChapterFeedback | null;
  chapters: CampaignChapterHudItem[];
}

export interface ORICampaignContext {
  currentActId: CampaignActId;
  currentActRoman: 'I' | 'II' | 'III' | 'IV';
  currentActTitle: string;
  currentChapterId: CampaignChapterId;
  currentChapterNumber: number;
  currentChapterTitle: string;
  activeObjectiveId: string | null;
  activeObjectiveTitle: string | null;
  completedObjectiveIds: string[];
  recentDiscoveries: string[];
  unlockedEvidenceIds: string[];
  relevantLandmarkIds: string[];
  chapterDialogueRefs: string[];
  completedChapterCount: number;
  totalChapterCount: number;
  investigation?: OriInvestigationSummary;
}
