import type { SerializedCampaign20State } from '../../story/campaign/CampaignTypes';
import type { SerializedMysteryBoardState } from '../../story/investigation/MysteryBoardTypes';

export type ChapterId =
  | 'ch1_alone_on_nova7'
  | 'ch2_silent_outpost'
  | 'ch3_beneath_the_ice'
  | 'ch4_last_hope'
  | 'ch5_long_way_home';

export type ChapterStatus = 'playable' | 'locked';

export interface ChapterDefinition {
  id: ChapterId;
  number: number;
  title: string;
  subtitle: string;
  location: string;
  description: string;
  status: ChapterStatus;
  prerequisites: string[];
  missionIds: string[];
}

export type ObjectiveConditionKind =
  | 'suit_diagnostic'
  | 'move_and_look'
  | 'mine_blocks'
  | 'collect_basalt'
  | 'collect_crystals'
  | 'craft_item'
  | 'eva_safe_zone_cycle'
  | 'build_shelter'
  | 'inspect_spacecraft'
  | 'open_planetary_map'
  | 'reach_outpost'
  | 'enter_outpost'
  | 'inspect_power_panel'
  | 'restore_aux_power'
  | 'recover_research_logs'
  | 'inspect_comms_array'
  | 'repair_comms_array'
  | 'activate_comms_array'
  | 'unlock_sector_b'
  | 'enter_drill_gallery'
  | 'activate_complex_access'
  | 'restore_lab_power'
  | 'archive_underground_logs'
  | 'recover_nav_component'
  | 'repair_signal_receiver'
  | 'analyze_deep_frequency'
  | 'restore_archive_power'
  | 'recover_lost_nav_core'
  | 'surface_ori_debrief'
  | 'inspect_flight_diagnostics'
  | 'decode_nav_archive'
  | 'overhaul_propulsion'
  | 'test_propulsion'
  | 'establish_base_fuel_power'
  | 'load_ship_fuel_cells'
  | 'sync_outpost_orbital_comms'
  | 'install_launch_control'
  | 'verify_prelaunch_readiness'
  | 'complete_ch4_finale'
  | 'ch5_confirm_departure'
  | 'ch5_complete_launch_ascent'
  | 'ch5_inspect_ship_status'
  | 'ch5_monitor_life_support'
  | 'ch5_check_nav_systems'
  | 'ch5_complete_engineering_task'
  | 'ch5_observe_viewport'
  | 'ch5_inspect_comms_console'
  | 'ch5_compare_archived_logs'
  | 'ch5_isolate_signal_source'
  | 'ch5_diagnose_nav_conflict'
  | 'ch5_complete_course_correction'
  | 'ch5_confirm_earth_approach'
  | 'ch5_complete_final_diagnostics'
  | 'ch5_establish_earth_comms'
  | 'ch5_complete_earth_return';

export interface MissionObjectiveDefinition {
  id: string;
  title: string;
  hint: string;
  mobileHint?: string;
  conditionKind: ObjectiveConditionKind;
  targetCount: number;
  optional?: boolean;
}

export interface MissionReward {
  description: string;
  grantItems?: ReadonlyArray<{ itemId: string; quantity: number }>;
  unlockJournalIds?: ReadonlyArray<string>;
}

export interface MissionDefinition {
  id: string;
  chapterId: ChapterId;
  order: number;
  title: string;
  description: string;
  objectives: ReadonlyArray<MissionObjectiveDefinition>;
  prerequisites: ReadonlyArray<string>;
  rewards: MissionReward;
  introDialogueId?: string;
  completionDialogueId?: string;
}

export type TutorialStepId =
  | 'onboard_move'
  | 'onboard_camera'
  | 'onboard_inspect'
  | 'onboard_interact'
  | 'onboard_collect'
  | 'onboard_inventory'
  | 'onboard_oxygen'
  | 'onboard_mission'
  | 'movement_camera'
  | 'suit_diagnostics'
  | 'oxygen_health'
  | 'resource_collection'
  | 'mining'
  | 'inventory_hotbar'
  | 'crafting'
  | 'building_shelter'
  | 'safe_zone_awareness'
  | 'mission_completion';

export interface TutorialDefinition {
  id: TutorialStepId;
  order: number;
  title: string;
  summary: string;
  desktopInstruction: string;
  mobileInstruction: string;
}

export type OriTone = 'info' | 'warning' | 'transmission' | 'success';

export interface OriDialogueDefinition {
  id: string;
  speaker: 'ORI';
  channel: string;
  text: string;
  tone: OriTone;
  durationSeconds: number;
  priority: number;
}

export interface ActiveOriDialogue {
  id: string;
  speaker: 'ORI';
  channel: string;
  text: string;
  tone: OriTone;
  remainingSeconds: number;
  sequenceId: number;
}

export type JournalCategory = 'research_log' | 'discovery';

export interface JournalEntryDefinition {
  id: string;
  category: JournalCategory;
  title: string;
  subtitle: string;
  timestampLabel: string;
  body: string;
  chapterId: ChapterId;
}

export interface StoryGameplayMetrics {
  distanceMoved: number;
  cameraRotated: boolean;
  suitDiagnosticCompleted: boolean;
  objectInspected?: boolean;
  inventoryOpened?: boolean;
  oxygenUnderstood?: boolean;
  onboardingSkipped?: boolean;
  blocksMined: number;
  basaltCollected: number;
  crystalsCollected: number;
  itemsCrafted: number;
  blocksPlaced: number;
  baseStructuresBuilt: number;
  leftSafeZone: boolean;
  returnedToSafeZone: boolean;
  spacecraftInspected: boolean;
  shipSystemsRepaired: number;
  // Chapter 2 — The Silent Outpost metrics
  ch2SignalReceived: boolean;
  planetaryMapOpened: boolean;
  outpostDiscovered: boolean;
  outpostEntered: boolean;
  powerPanelInspected: boolean;
  auxiliaryPowerRestored: boolean;
  researchLogsRecovered: number;
  commsArrayInspected: boolean;
  commsArrayRepaired: boolean;
  commsArrayActivated: boolean;
  // Chapter 3 — Beneath the Ice metrics
  sectorBUnlocked: boolean;
  drillGalleryEntered: boolean;
  complexAccessActivated: boolean;
  labPowerRestored: boolean;
  undergroundLogsArchived: number;
  navComponentRecovered: boolean;
  deepChamberEntered: boolean;
  signalReceiverRepaired: boolean;
  deepFrequencyAnalyzed: boolean;
  archivePowerRestored: boolean;
  lostNavCoreRecovered: boolean;
  surfaceDebriefCompleted: boolean;
  // Chapter 4 — The Last Hope metrics
  flightDiagnosticsRun: boolean;
  navArchiveDecoded: boolean;
  propulsionRepaired: boolean;
  propulsionTested: boolean;
  baseFuelPowerVerified: boolean;
  fuelCellsLoaded: number;
  orbitalCommsSynced: boolean;
  launchControlInstalled: boolean;
  preLaunchChecklistVerified: boolean;
  finaleSequenceCompleted: boolean;
  // Chapter 5 — The Long Way Home metrics
  ch5DepartureConfirmed: boolean;
  ch5LaunchSequenceCompleted: boolean;
  ch5ShipStatusInspected: boolean;
  ch5LifeSupportMonitored: boolean;
  ch5NavSystemsChecked: boolean;
  ch5EngineeringMaintenanceDone: boolean;
  ch5ObservationWindowVisited: boolean;
  ch5AnomalousSignalDetected: boolean;
  ch5CommsConsoleInspected: boolean;
  ch5ArchivedLogsCompared: boolean;
  ch5SignalSourceIsolated: boolean;
  ch5NavigationConflictActive: boolean;
  ch5NavigationConflictDiagnosed: boolean;
  ch5CourseCorrectionCompleted: boolean;
  ch5EarthApproachConfirmed: boolean;
  ch5FinalDiagnosticsCompleted: boolean;
  ch5EarthCommsEstablished: boolean;
  ch5EarthArrivalCompleted: boolean;
  ch5CampaignCompleted: boolean;
}

export interface SerializedStoryState {
  campaignId: 'the_long_way_home';
  currentChapterId: ChapterId;
  currentMissionId: string | null;
  completedMissionIds: string[];
  chapterCompletedIds: ChapterId[];
  objectiveProgress: Record<string, number>;
  tutorialCompletedIds: TutorialStepId[];
  tutorialDismissedIds: TutorialStepId[];
  unlockedJournalIds: string[];
  discoveredLocations: string[];
  cinematicCompleted: boolean;
  chapterIntroSeenIds: ChapterId[];
  oriTriggeredIds: string[];
  metrics: StoryGameplayMetrics;
  /** Stage N2: Optional 20-chapter campaign state stored cleanly inside SaveGameV8 */
  campaign20?: SerializedCampaign20State;
  /** Stage N3: Persistent Mystery Board investigation state stored cleanly inside SaveGameV8 */
  mysteryBoard?: SerializedMysteryBoardState;
}

export interface MissionObjectiveProgressView {
  id: string;
  title: string;
  hint: string;
  current: number;
  target: number;
  completed: boolean;
  optional: boolean;
}

export interface ActiveMissionHudView {
  id: string;
  chapterId: ChapterId;
  title: string;
  description: string;
  objectives: MissionObjectiveProgressView[];
  completedRequiredCount: number;
  totalRequiredCount: number;
}

export interface MissionNotificationHud {
  id: number;
  kind: 'mission_started' | 'mission_completed' | 'chapter_completed' | 'journal_unlocked';
  title: string;
  subtitle: string;
}

export interface TransmissionSequenceHud {
  active: boolean;
  sequenceKind:
    | 'ch2_intro'
    | 'ch2_final_transmission'
    | 'ch3_intro'
    | 'ch3_deep_signal'
    | 'ch3_surface_debrief'
    | 'ch4_intro'
    | 'ch4_trajectory_decoded'
    | 'ch4_final_signal'
    | 'ch4_finale_ready'
    | 'ch5_intro'
    | 'ch5_signal_mystery_resolved'
    | 'ch5_course_restored'
    | 'ch5_earth_comms_handshake';
  title: string;
  speaker: 'ori' | 'astronaut' | 'radio' | 'unknown';
  speakerLabel: string;
  text: string;
  stepIndex: number;
  totalSteps: number;
  showStatic: boolean;
}

export interface StoryHudState {
  campaignTitle: string;
  settingName: string;
  currentChapterId: ChapterId;
  currentChapterNumber: number;
  currentChapterTitle: string;
  chapterCompleted: boolean;
  chapterCompletedIds: ChapterId[];
  chapter3Unlocked: boolean;
  chapter4Unlocked: boolean;
  chapter5Unlocked: boolean;
  campaignCompleted?: boolean;
  activeMission: ActiveMissionHudView | null;
  completedMissionIds: string[];
  unlockedJournalIds: string[];
  discoveredLocations: string[];
  activeTutorial: TutorialDefinition | null;
  completedTutorialIds: TutorialStepId[];
  activeDialogue: ActiveOriDialogue | null;
  notification: MissionNotificationHud | null;
  activeChapterIntro: ChapterDefinition | null;
  isJournalOpen: boolean;
  cinematicCompleted: boolean;
  suitDiagnosticCompleted: boolean;
}

export type CinematicSceneId =
  | 'departure'
  | 'the_signal'
  | 'malfunction'
  | 'emergency_landing'
  | 'awakening'
  | 'player_control';

export type AwakeningStage =
  | 'none'
  | 'blackout'
  | 'returning'
  | 'astronaut_audio'
  | 'helmet_boot'
  | 'ori_init'
  | 'cockpit_interactive'
  | 'pod_exit';

export interface HelmetBootLine {
  id: string;
  label: string;
  status: string;
  severity: 'info' | 'warning' | 'critical' | 'ok';
}

export interface CinematicHudState {
  active: boolean;
  isReplay: boolean;
  sceneId: CinematicSceneId;
  sceneIndex: number;
  totalScenes: number;
  elapsedSeconds: number;
  durationSeconds: number;
  progress: number;
  showTitleCard: boolean;
  locationStamp: string;
  captionSpeaker: string | null;
  captionText: string | null;
  signalAlert: string | null;
  warningBanner: string | null;
  blackoutOpacity: number;
  awakeningStage: AwakeningStage;
  awakeningBlurPx: number;
  awakeningVignette: number;
  helmetBootLines: HelmetBootLine[];
  cockpitInteractReady: boolean;
  cockpitLookEnabled: boolean;
}

