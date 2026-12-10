import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureId } from '../base/BaseTypes';
import { ItemId } from '../inventory/ItemTypes';
import { ShipSystemId } from '../ship/ShipTypes';
import { OxygenWarningLevel } from '../survival/OxygenSystem';
import {
  ALL_MISSIONS,
  CAMPAIGN_ID,
  CAMPAIGN_TITLE,
  CHAPTER_1_MISSIONS,
  CHAPTER_2_MISSIONS,
  CHAPTER_3_MISSIONS,
  CHAPTER_4_MISSIONS,
  CHAPTER_5_MISSIONS,
  CHAPTER_BY_ID,
  createDefaultStoryState,
  JOURNAL_BY_ID,
  MISSION_BY_ID,
  ORI_DIALOGUES,
  SETTING_NAME,
  TUTORIAL_BY_ID,
  TUTORIAL_DEFINITIONS,
} from './CampaignData';
import {
  ActiveMissionHudView,
  ActiveOriDialogue,
  ChapterDefinition,
  ChapterId,
  MissionDefinition,
  MissionNotificationHud,
  MissionObjectiveDefinition,
  MissionObjectiveProgressView,
  OriDialogueDefinition,
  SerializedStoryState,
  StoryHudState,
  TutorialDefinition,
  TutorialStepId,
} from './StoryTypes';

export interface StoryRewardCallback {
  onGrantItems?: (items: ReadonlyArray<{ itemId: ItemId; quantity: number }>) => void;
  onMissionCompleteSound?: () => void;
  onOriToneSound?: (tone: OriDialogueDefinition['tone']) => void;
  onStateMutated?: (reason: string) => void;
  onChapter2Transition?: () => void;
  onChapter2FinalTransmission?: () => void;
  onChapter3Transition?: () => void;
  onChapter3DeepSignal?: () => void;
  onChapter4Transition?: () => void;
  onChapter4TrajectoryDecoded?: () => void;
  onChapter4OrbitalSignal?: () => void;
  onChapter4FinaleReady?: () => void;
  onChapter5Transition?: () => void;
  onChapter5SignalResolved?: () => void;
  onChapter5CourseRestored?: () => void;
  onChapter5EarthCommsEstablished?: () => void;
  onCampaignCompleted?: () => void;
}

/**
 * Pure, React-independent story, mission, ORI dialogue, tutorial, and journal coordinator.
 * All progression is strictly driven by real gameplay events and serialized cleanly into SaveGameV2.
 */
export class StoryManager {
  private state: SerializedStoryState;
  private readonly callbacks: StoryRewardCallback;

  private activeDialogue: ActiveOriDialogue | null = null;
  private dialogueQueue: OriDialogueDefinition[] = [];
  private dialogueSeq = 0;

  private notification: MissionNotificationHud | null = null;
  private notificationTimer = 0;
  private notificationSeq = 0;

  private activeChapterIntro: ChapterDefinition | null = null;
  private isJournalOpen = false;
  private replayedTutorialId: TutorialStepId | null = null;
  private lastInSafeZone = true;
  private lowOxygenCooldown = 0;
  private criticalOxygenCooldown = 0;

  private readonly listeners = new Set<(hud: StoryHudState) => void>();

  constructor(callbacks: StoryRewardCallback = {}, initial?: SerializedStoryState) {
    this.callbacks = callbacks;
    this.state = initial ? structuredClone(initial) : createDefaultStoryState();
  }

  public onChange(listener: (hud: StoryHudState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const snap = this.getHudState();
    for (const l of this.listeners) {
      l(snap);
    }
  }

  private markMutated(reason: string): void {
    this.callbacks.onStateMutated?.(reason);
  }

  public resetForNewCampaign(cinematicCompleted = false): void {
    this.state = createDefaultStoryState({ cinematicCompleted });
    this.activeDialogue = null;
    this.dialogueQueue = [];
    this.notification = null;
    this.notificationTimer = 0;
    this.activeChapterIntro = null;
    this.isJournalOpen = false;
    this.replayedTutorialId = null;
    this.lastInSafeZone = true;
    this.lowOxygenCooldown = 0;
    this.criticalOxygenCooldown = 0;
    this.emit();
  }

  public exportState(): SerializedStoryState {
    return structuredClone(this.state);
  }

  public restoreState(saved: SerializedStoryState): void {
    const defaults = createDefaultStoryState({
      cinematicCompleted: saved.cinematicCompleted,
    });
    this.state = {
      ...defaults,
      ...structuredClone(saved),
      metrics: {
        ...defaults.metrics,
        ...(saved.metrics ?? {}),
      },
    };
    this.activeDialogue = null;
    this.dialogueQueue = [];
    this.notification = null;
    this.notificationTimer = 0;
    this.activeChapterIntro = null;
    this.isJournalOpen = false;
    this.replayedTutorialId = null;
    this.lastInSafeZone = true;
    this.lowOxygenCooldown = 0;
    this.criticalOxygenCooldown = 0;

    // Seamless backward-compatibility for saves that finished Chapter 1 or 2 before the next stage existed
    const shouldBeginCh2FromLegacy =
      this.state.chapterCompletedIds.includes('ch1_alone_on_nova7') &&
      this.state.currentChapterId === 'ch1_alone_on_nova7' &&
      !this.state.chapterCompletedIds.includes('ch2_silent_outpost');

    const shouldBeginCh3FromLegacy =
      this.state.chapterCompletedIds.includes('ch2_silent_outpost') &&
      (this.state.currentChapterId === 'ch2_silent_outpost' ||
        this.state.currentMissionId === null) &&
      !this.state.chapterCompletedIds.includes('ch3_beneath_the_ice');

    const shouldBeginCh4FromLegacy =
      this.state.chapterCompletedIds.includes('ch3_beneath_the_ice') &&
      (this.state.currentChapterId === 'ch3_beneath_the_ice' ||
        this.state.currentMissionId === null) &&
      !this.state.chapterCompletedIds.includes('ch4_last_hope');

    const shouldBeginCh5FromLegacy =
      this.state.chapterCompletedIds.includes('ch4_last_hope') &&
      (this.state.currentChapterId === 'ch4_last_hope' ||
        this.state.currentMissionId === null) &&
      !this.state.chapterCompletedIds.includes('ch5_long_way_home');

    if (shouldBeginCh2FromLegacy) {
      this.activateChapter2(true);
    } else if (shouldBeginCh3FromLegacy) {
      this.activateChapter3(true);
    } else if (shouldBeginCh4FromLegacy) {
      this.activateChapter4(true);
    } else if (shouldBeginCh5FromLegacy) {
      this.activateChapter5(false);
    } else {
      this.recomputeMissionObjectives(false);
    }
    this.emit();
  }

  public isCinematicCompleted(): boolean {
    return this.state.cinematicCompleted;
  }

  public isSuitDiagnosticCompleted(): boolean {
    return this.state.metrics.suitDiagnosticCompleted;
  }

  public isJournalModalOpen(): boolean {
    return this.isJournalOpen;
  }

  public setJournalOpen(open: boolean): void {
    if (this.isJournalOpen === open) return;
    this.isJournalOpen = open;
    this.emit();
  }

  public toggleJournal(): void {
    this.setJournalOpen(!this.isJournalOpen);
  }

  /**
   * Called when the opening cinematic finishes or is skipped into Chapter 1 gameplay.
   */
  public markCinematicCompletedAndBeginChapter1(showIntro = true): void {
    const changed = !this.state.cinematicCompleted;
    this.state.cinematicCompleted = true;

    if (
      showIntro &&
      !this.state.chapterIntroSeenIds.includes('ch1_alone_on_nova7')
    ) {
      this.state.chapterIntroSeenIds.push('ch1_alone_on_nova7');
      this.activeChapterIntro = CHAPTER_BY_ID.ch1_alone_on_nova7;
    }

    this.triggerOriOnce('ori_ch1_awakening');

    if (changed) {
      this.markMutated('cinematic-completed');
    }
    this.emit();
  }

  public dismissChapterIntro(): void {
    if (!this.activeChapterIntro) return;
    this.activeChapterIntro = null;
    this.emit();
  }

  public dismissActiveDialogue(): void {
    if (!this.activeDialogue) return;
    this.activeDialogue = null;
    this.promoteQueuedDialogue();
    this.emit();
  }

  public dismissActiveTutorial(): void {
    const current = this.resolveActiveTutorial();
    if (!current) return;

    if (this.replayedTutorialId === current.id) {
      this.replayedTutorialId = null;
      this.emit();
      return;
    }

    if (!this.state.tutorialDismissedIds.includes(current.id)) {
      this.state.tutorialDismissedIds.push(current.id);
      this.markMutated('tutorial-dismissed');
    }
    this.emit();
  }

  public replayTutorial(tutorialId: TutorialStepId): void {
    if (!TUTORIAL_BY_ID[tutorialId]) return;
    this.replayedTutorialId = tutorialId;
    this.emit();
  }

  public skipOnboarding(): void {
    this.replayedTutorialId = null;
    this.state.metrics.onboardingSkipped = true;
    let changed = false;
    for (const step of TUTORIAL_DEFINITIONS) {
      if (!this.state.tutorialDismissedIds.includes(step.id)) {
        this.state.tutorialDismissedIds.push(step.id);
        changed = true;
      }
    }
    if (changed) {
      this.markMutated('onboarding-skipped');
    }
    this.emit();
  }

  public acknowledgeOnboardingStep(): void {
    const current = this.resolveActiveTutorial();
    if (!current) return;
    if (current.id === 'onboard_oxygen') {
      this.state.metrics.oxygenUnderstood = true;
    }
    if (this.completeTutorial(current.id)) {
      this.markMutated('onboarding-acknowledged');
    }
    this.emit();
  }

  public recordObjectInspected(): void {
    let changed = false;
    if (!this.state.metrics.objectInspected) {
      this.state.metrics.objectInspected = true;
      changed = true;
    }
    if (this.completeTutorial('onboard_inspect')) {
      changed = true;
    }
    if (changed) {
      this.markMutated('onboarding-object-inspected');
      this.emit();
    }
  }

  // --- Real Gameplay Event Hooks ---

  public recordMovement(distanceDelta: number, cameraRotated: boolean): void {
    if (distanceDelta <= 0 && !cameraRotated) return;
    let changed = false;

    if (distanceDelta > 0) {
      this.state.metrics.distanceMoved =
        Math.round((this.state.metrics.distanceMoved + distanceDelta) * 100) / 100;
      changed = true;
    }
    if (cameraRotated) {
      if (!this.state.metrics.cameraRotated) {
        this.state.metrics.cameraRotated = true;
        changed = true;
      }
      if (this.completeTutorial('onboard_camera')) {
        changed = true;
      }
    }

    if (this.state.metrics.distanceMoved >= 2.0) {
      if (this.completeTutorial('onboard_move')) {
        changed = true;
      }
    }

    if (this.state.metrics.distanceMoved >= 2.5) {
      if (this.unlockDiscovery('disc_nova7_basin', 'NOVA-7 Equatorial Basin')) {
        changed = true;
      }
      if (this.state.metrics.cameraRotated) {
        if (this.completeTutorial('movement_camera')) {
          changed = true;
        }
      }
    }

    if (changed) {
      const progressed = this.recomputeMissionObjectives(true);
      if (progressed) {
        this.markMutated('story-movement-progress');
      }
      this.emit();
    }
  }

  public completeSuitDiagnostics(): { ok: boolean; alreadyCompleted: boolean } {
    if (this.state.metrics.suitDiagnosticCompleted) {
      return { ok: true, alreadyCompleted: true };
    }
    this.state.metrics.suitDiagnosticCompleted = true;
    this.completeTutorial('onboard_interact');
    this.completeTutorial('suit_diagnostics');
    this.completeTutorial('oxygen_health');
    this.unlockJournalEntry('log_malfunction_blackbox', false);
    this.recomputeMissionObjectives(true);
    this.markMutated('suit-diagnostics-completed');
    this.emit();
    return { ok: true, alreadyCompleted: false };
  }

  public recordBlockMined(blockType: VoxelBlockType): void {
    this.state.metrics.blocksMined += 1;
    this.completeTutorial('onboard_collect');
    this.completeTutorial('resource_collection');
    this.completeTutorial('mining');
    this.unlockJournalEntry('disc_basalt_regolith', true);

    if (blockType === VoxelBlockType.BASALT) {
      this.state.metrics.basaltCollected += 1;
    } else if (blockType === VoxelBlockType.CRYSTAL_ORE) {
      this.state.metrics.crystalsCollected += 1;
      this.unlockJournalEntry('disc_aether_crystal', true);
      this.triggerOriOnce('ori_crystal_discovery');
    }

    this.recomputeMissionObjectives(true);
    this.markMutated('story-block-mined');
    this.emit();
  }

  public recordBlockPlaced(): void {
    this.state.metrics.blocksPlaced += 1;
    this.completeTutorial('inventory_hotbar');
    this.emit();
  }

  public recordInventorySynced(itemCounts: Partial<Record<ItemId, number>>): void {
    const heldBasalt = itemCounts[ItemId.BASALT_BLOCK] ?? 0;
    const heldCrystals = itemCounts[ItemId.AETHER_CRYSTAL] ?? 0;
    let changed = false;

    if (heldBasalt > this.state.metrics.basaltCollected) {
      this.state.metrics.basaltCollected = heldBasalt;
      changed = true;
    }
    if (heldCrystals > this.state.metrics.crystalsCollected) {
      this.state.metrics.crystalsCollected = heldCrystals;
      changed = true;
      if (heldCrystals > 0) {
        this.unlockJournalEntry('disc_aether_crystal', false);
      }
    }

    if (changed) {
      this.recomputeMissionObjectives(true);
      this.emit();
    }
  }

  public recordInventoryOpened(): void {
    // Only marks the inventory/hotbar tutorial complete; NEVER completes a mission objective!
    let changed = false;
    if (!this.state.metrics.inventoryOpened) {
      this.state.metrics.inventoryOpened = true;
      changed = true;
    }
    if (this.completeTutorial('onboard_inventory')) {
      changed = true;
    }
    if (this.completeTutorial('inventory_hotbar')) {
      changed = true;
    }
    if (changed) {
      this.markMutated('tutorial-inventory');
      this.emit();
    }
  }

  public recordItemCrafted(): void {
    this.state.metrics.itemsCrafted += 1;
    this.completeTutorial('crafting');
    this.recomputeMissionObjectives(true);
    this.markMutated('story-item-crafted');
    this.emit();
  }

  public recordSafeZoneStatus(
    inSafeZone: boolean,
    oxygenWarning: OxygenWarningLevel
  ): void {
    let changed = false;

    if (this.lastInSafeZone && !inSafeZone) {
      this.state.metrics.leftSafeZone = true;
      this.triggerOriOnce('ori_first_eva_exit');
      changed = true;
    } else if (
      !this.lastInSafeZone &&
      inSafeZone &&
      this.state.metrics.leftSafeZone
    ) {
      this.state.metrics.returnedToSafeZone = true;
      this.state.metrics.oxygenUnderstood = true;
      this.completeTutorial('onboard_oxygen');
      this.completeTutorial('safe_zone_awareness');
      changed = true;
    }
    this.lastInSafeZone = inSafeZone;

    if (!inSafeZone) {
      if (
        (oxygenWarning === 'critical' || oxygenWarning === 'depleted') &&
        this.criticalOxygenCooldown <= 0
      ) {
        this.criticalOxygenCooldown = 28;
        this.enqueueOriDialogue(ORI_DIALOGUES.ori_oxygen_critical);
        changed = true;
      } else if (oxygenWarning === 'low' && this.lowOxygenCooldown <= 0) {
        this.lowOxygenCooldown = 36;
        this.enqueueOriDialogue(ORI_DIALOGUES.ori_oxygen_low);
        changed = true;
      }
    }

    if (changed) {
      const progressed = this.recomputeMissionObjectives(true);
      if (progressed) {
        this.markMutated('story-safezone-progress');
      }
      this.emit();
    }
  }

  public recordBaseStructureBuilt(
    _structureType: BaseStructureId,
    totalStructures: number
  ): void {
    this.state.metrics.baseStructuresBuilt = Math.max(
      this.state.metrics.baseStructuresBuilt + 1,
      totalStructures
    );
    this.completeTutorial('building_shelter');
    this.unlockDiscovery('disc_emergency_shelter', 'NOVA-7 Surface Outpost');
    this.recomputeMissionObjectives(true);
    this.markMutated('story-shelter-built');
    this.emit();
  }

  public recordSpacecraftInspected(): void {
    const first = !this.state.metrics.spacecraftInspected;
    this.state.metrics.spacecraftInspected = true;
    this.completeTutorial('onboard_mission');
    this.unlockDiscovery('disc_crash_site_vessel', 'Downed Research Spacecraft');
    this.unlockJournalEntry('log_spacecraft_assessment', first);
    if (first) {
      this.triggerOriOnce('ori_spacecraft_damaged');
    }
    this.recomputeMissionObjectives(true);
    if (first) {
      this.markMutated('story-spacecraft-inspected');
    }
    this.emit();
  }

  public recordShipSystemRepaired(_systemId: ShipSystemId, repairedTotal: number): void {
    this.state.metrics.shipSystemsRepaired = Math.max(
      this.state.metrics.shipSystemsRepaired,
      repairedTotal
    );
    this.markMutated('story-ship-repaired');
    this.emit();
  }

  // --- Chapter 2 — The Silent Outpost Gameplay Event Hooks ---

  public recordPlanetaryMapOpened(): void {
    const first = !this.state.metrics.planetaryMapOpened;
    this.state.metrics.planetaryMapOpened = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-map-opened');
      this.emit();
    }
  }

  public recordOutpostDiscovered(): void {
    const first = !this.state.metrics.outpostDiscovered;
    this.state.metrics.outpostDiscovered = true;
    this.unlockDiscovery('disc_silent_outpost', 'Outpost-04 // Silent Research Station');
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-outpost-discovered');
      this.emit();
    }
  }

  public recordOutpostEntered(): void {
    const first = !this.state.metrics.outpostEntered;
    this.state.metrics.outpostDiscovered = true;
    this.state.metrics.outpostEntered = true;
    this.unlockDiscovery('disc_silent_outpost', 'Outpost-04 // Silent Research Station');
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-outpost-entered');
      this.emit();
    }
  }

  public recordPowerPanelInspected(): void {
    const first = !this.state.metrics.powerPanelInspected;
    this.state.metrics.outpostDiscovered = true;
    this.state.metrics.powerPanelInspected = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-power-inspected');
      this.emit();
    }
  }

  public recordAuxiliaryPowerRestored(): void {
    const first = !this.state.metrics.auxiliaryPowerRestored;
    this.state.metrics.outpostDiscovered = true;
    this.state.metrics.powerPanelInspected = true;
    this.state.metrics.auxiliaryPowerRestored = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-aux-power-restored');
      this.emit();
    }
  }

  public recordResearchLogRecovered(
    journalId: string,
    totalRecoveredCount: number
  ): void {
    const unlocked = this.unlockJournalEntry(journalId, true);
    const prevCount = this.state.metrics.researchLogsRecovered;
    this.state.metrics.researchLogsRecovered = Math.max(
      prevCount,
      totalRecoveredCount
    );
    const progressed = this.recomputeMissionObjectives(true);
    if (unlocked || this.state.metrics.researchLogsRecovered !== prevCount || progressed) {
      this.markMutated('story-ch2-research-log');
      this.emit();
    }
  }

  public recordCommsArrayInspected(): void {
    const first = !this.state.metrics.commsArrayInspected;
    this.state.metrics.commsArrayInspected = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-array-inspected');
      this.emit();
    }
  }

  public recordCommsArrayRepaired(): void {
    const first = !this.state.metrics.commsArrayRepaired;
    this.state.metrics.commsArrayInspected = true;
    this.state.metrics.commsArrayRepaired = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch2-array-repaired');
      this.emit();
    }
  }

  public recordCommsArrayActivated(): void {
    const first = !this.state.metrics.commsArrayActivated;
    this.state.metrics.commsArrayInspected = true;
    this.state.metrics.commsArrayRepaired = true;
    this.state.metrics.commsArrayActivated = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter2FinalTransmission?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch2-array-activated');
      this.emit();
    }
  }

  // --- Chapter 3 — Beneath the Ice Gameplay Event Hooks ---

  public recordSectorBUnlocked(): void {
    const first = !this.state.metrics.sectorBUnlocked;
    this.state.metrics.sectorBUnlocked = true;
    this.unlockDiscovery('disc_subglacial_shaft', 'Sector-B Drill Vestibule');
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-sector-b-unlocked');
      this.emit();
    }
  }

  public recordDrillGalleryEntered(): void {
    const first = !this.state.metrics.drillGalleryEntered;
    this.state.metrics.drillGalleryEntered = true;
    if (first) {
      this.triggerOriOnce('ori_ch3_drill_gallery_warning');
    }
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-drill-gallery-entered');
      this.emit();
    }
  }

  public recordComplexAccessActivated(): void {
    const first = !this.state.metrics.complexAccessActivated;
    this.state.metrics.drillGalleryEntered = true;
    this.state.metrics.complexAccessActivated = true;
    this.unlockDiscovery('disc_descent_report', 'Sub-Glacial Drill Gallery (-18m)');
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-complex-access');
      this.emit();
    }
  }

  public recordLabPowerRestored(): void {
    const first = !this.state.metrics.labPowerRestored;
    this.state.metrics.labPowerRestored = true;
    this.unlockDiscovery(
      'disc_descent_report',
      'Sub-Glacial Research Complex (-18m)'
    );
    if (first) {
      this.triggerOriOnce('ori_ch3_lab_power_online');
    }
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-lab-power');
      this.emit();
    }
  }

  public recordUndergroundLogArchived(
    journalId: string,
    totalArchivedCount: number
  ): void {
    const unlocked = this.unlockJournalEntry(journalId, true);
    const prev = this.state.metrics.undergroundLogsArchived;
    this.state.metrics.undergroundLogsArchived = Math.max(
      prev,
      totalArchivedCount
    );
    const progressed = this.recomputeMissionObjectives(true);
    if (
      unlocked ||
      this.state.metrics.undergroundLogsArchived !== prev ||
      progressed
    ) {
      this.markMutated('story-ch3-lab-log');
      this.emit();
    }
  }

  public recordNavComponentRecovered(): void {
    const first = !this.state.metrics.navComponentRecovered;
    this.state.metrics.navComponentRecovered = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-nav-component');
      this.emit();
    }
  }

  public recordDeepChamberEntered(): void {
    const first = !this.state.metrics.deepChamberEntered;
    this.state.metrics.deepChamberEntered = true;
    if (first) {
      this.triggerOriOnce('ori_ch3_deep_chamber_entered');
    }
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-deep-chamber');
      this.emit();
    }
  }

  public recordSignalReceiverRepaired(): void {
    const first = !this.state.metrics.signalReceiverRepaired;
    this.state.metrics.deepChamberEntered = true;
    this.state.metrics.signalReceiverRepaired = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-receiver-repaired');
      this.emit();
    }
  }

  public recordDeepFrequencyAnalyzed(): void {
    const first = !this.state.metrics.deepFrequencyAnalyzed;
    this.state.metrics.deepChamberEntered = true;
    this.state.metrics.signalReceiverRepaired = true;
    this.state.metrics.deepFrequencyAnalyzed = true;
    this.unlockJournalEntry('log_ch3_deep_signal_echo', first);
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter3DeepSignal?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch3-frequency-analyzed');
      this.emit();
    }
  }

  public recordArchivePowerRestored(): void {
    const first = !this.state.metrics.archivePowerRestored;
    this.state.metrics.archivePowerRestored = true;
    if (first) {
      this.triggerOriOnce('ori_ch3_archive_power_online');
    }
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-archive-power');
      this.emit();
    }
  }

  public recordLostNavCoreRecovered(): void {
    const first = !this.state.metrics.lostNavCoreRecovered;
    this.state.metrics.archivePowerRestored = true;
    this.state.metrics.lostNavCoreRecovered = true;
    if (first) {
      this.triggerOriOnce('ori_ch3_core_recovered');
    }
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-lost-core');
      this.emit();
    }
  }

  public recordSurfaceDebriefCompleted(): void {
    const first = !this.state.metrics.surfaceDebriefCompleted;
    this.state.metrics.surfaceDebriefCompleted = true;
    this.unlockDiscovery(
      'disc_navigation_core_recovered',
      'NOVA-7 Navigation Core Secured'
    );
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch3-surface-debrief');
      this.emit();
    }
  }

  // --- Chapter 4 — The Last Hope Gameplay Event Hooks ---

  public recordFlightDiagnosticsRun(): void {
    const first = !this.state.metrics.flightDiagnosticsRun;
    this.state.metrics.flightDiagnosticsRun = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch4-diagnostics');
      this.emit();
    }
  }

  public recordNavArchiveDecoded(): void {
    const first = !this.state.metrics.navArchiveDecoded;
    this.state.metrics.flightDiagnosticsRun = true;
    this.state.metrics.navArchiveDecoded = true;
    this.unlockJournalEntry('log_ch4_nav_trajectory', first);
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter4TrajectoryDecoded?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch4-nav-decoded');
      this.emit();
    }
  }

  public recordPropulsionRepaired(): void {
    const first = !this.state.metrics.propulsionRepaired;
    this.state.metrics.propulsionRepaired = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch4-propulsion-repaired');
      this.emit();
    }
  }

  public recordPropulsionTested(): void {
    const first = !this.state.metrics.propulsionTested;
    this.state.metrics.propulsionRepaired = true;
    this.state.metrics.propulsionTested = true;
    this.unlockJournalEntry('log_ch4_propulsion_report', first);
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch4-propulsion-tested');
      this.emit();
    }
  }

  public recordBaseFuelPowerVerified(): void {
    const first = !this.state.metrics.baseFuelPowerVerified;
    this.state.metrics.baseFuelPowerVerified = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch4-fuel-grid');
      this.emit();
    }
  }

  public recordFuelCellsLoaded(loadedCount: number): void {
    const prev = this.state.metrics.fuelCellsLoaded;
    this.state.metrics.baseFuelPowerVerified = true;
    this.state.metrics.fuelCellsLoaded = Math.max(prev, loadedCount);
    const progressed = this.recomputeMissionObjectives(true);
    if (this.state.metrics.fuelCellsLoaded !== prev || progressed) {
      this.markMutated('story-ch4-fuel-loaded');
      this.emit();
    }
  }

  public recordOrbitalCommsSynced(): void {
    const first = !this.state.metrics.orbitalCommsSynced;
    this.state.metrics.orbitalCommsSynced = true;
    this.unlockJournalEntry('log_ch4_final_automated_signal', first);
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter4OrbitalSignal?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch4-orbital-comms');
      this.emit();
    }
  }

  public recordLaunchControlInstalled(): void {
    const first = !this.state.metrics.launchControlInstalled;
    this.state.metrics.launchControlInstalled = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch4-launch-control');
      this.emit();
    }
  }

  public recordPreLaunchChecklistVerified(): void {
    const first = !this.state.metrics.preLaunchChecklistVerified;
    this.state.metrics.preLaunchChecklistVerified = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch4-checklist-verified');
      this.emit();
    }
  }

  public recordCh4FinaleCompleted(): void {
    const first = !this.state.metrics.finaleSequenceCompleted;
    this.state.metrics.preLaunchChecklistVerified = true;
    this.state.metrics.finaleSequenceCompleted = true;
    this.unlockDiscovery(
      'disc_ch4_departure_readiness',
      'Aethelgard-IV Launch Hold Cleared'
    );
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter4FinaleReady?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch4-finale');
      this.emit();
    }
  }

  // --- Chapter 5 — The Long Way Home Gameplay Event Hooks ---

  public recordCh5DepartureConfirmed(): void {
    const first = !this.state.metrics.ch5DepartureConfirmed;
    this.state.metrics.ch5DepartureConfirmed = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-departure-confirmed');
      this.emit();
    }
  }

  public recordCh5LaunchSequenceCompleted(): void {
    const first = !this.state.metrics.ch5LaunchSequenceCompleted;
    this.state.metrics.ch5DepartureConfirmed = true;
    this.state.metrics.ch5LaunchSequenceCompleted = true;
    this.unlockDiscovery('disc_ch5_orbital_ascent', 'High Saturn Orbit · Corridor 04-A');
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-launch-completed');
      this.emit();
    }
  }

  public recordCh5ShipStatusInspected(): void {
    const first = !this.state.metrics.ch5ShipStatusInspected;
    this.state.metrics.ch5ShipStatusInspected = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-ship-status');
      this.emit();
    }
  }

  public recordCh5LifeSupportMonitored(): void {
    const first = !this.state.metrics.ch5LifeSupportMonitored;
    this.state.metrics.ch5LifeSupportMonitored = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-life-support');
      this.emit();
    }
  }

  public recordCh5NavSystemsChecked(): void {
    const first = !this.state.metrics.ch5NavSystemsChecked;
    this.state.metrics.ch5NavSystemsChecked = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-nav-checked');
      this.emit();
    }
  }

  public recordCh5EngineeringMaintenanceDone(): void {
    const first = !this.state.metrics.ch5EngineeringMaintenanceDone;
    this.state.metrics.ch5EngineeringMaintenanceDone = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-engineering-done');
      this.emit();
    }
  }

  public recordCh5ObservationWindowVisited(): void {
    const first = !this.state.metrics.ch5ObservationWindowVisited;
    this.state.metrics.ch5ObservationWindowVisited = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-observation-window');
      this.emit();
    }
  }

  public recordCh5CommsConsoleInspected(): void {
    const first = !this.state.metrics.ch5CommsConsoleInspected;
    this.state.metrics.ch5AnomalousSignalDetected = true;
    this.state.metrics.ch5CommsConsoleInspected = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-comms-inspected');
      this.emit();
    }
  }

  public recordCh5ArchivedLogsCompared(): void {
    const first = !this.state.metrics.ch5ArchivedLogsCompared;
    this.state.metrics.ch5AnomalousSignalDetected = true;
    this.state.metrics.ch5CommsConsoleInspected = true;
    this.state.metrics.ch5ArchivedLogsCompared = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-logs-compared');
      this.emit();
    }
  }

  public recordCh5SignalSourceIsolated(): void {
    const first = !this.state.metrics.ch5SignalSourceIsolated;
    this.state.metrics.ch5AnomalousSignalDetected = true;
    this.state.metrics.ch5CommsConsoleInspected = true;
    this.state.metrics.ch5ArchivedLogsCompared = true;
    this.state.metrics.ch5SignalSourceIsolated = true;
    this.state.metrics.ch5NavigationConflictActive = true;
    this.unlockJournalEntry('log_ch5_signal_truth_resolved', first);
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter5SignalResolved?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch5-signal-isolated');
      this.emit();
    }
  }

  public recordCh5NavigationConflictDiagnosed(): void {
    const first = !this.state.metrics.ch5NavigationConflictDiagnosed;
    this.state.metrics.ch5NavigationConflictActive = true;
    this.state.metrics.ch5NavigationConflictDiagnosed = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-conflict-diagnosed');
      this.emit();
    }
  }

  public recordCh5CourseCorrectionCompleted(): void {
    const first = !this.state.metrics.ch5CourseCorrectionCompleted;
    this.state.metrics.ch5NavigationConflictDiagnosed = true;
    this.state.metrics.ch5CourseCorrectionCompleted = true;
    this.state.metrics.ch5NavigationConflictActive = false;
    this.unlockJournalEntry('log_ch5_course_correction', first);
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter5CourseRestored?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch5-course-corrected');
      this.emit();
    }
  }

  public recordCh5EarthApproachConfirmed(): void {
    const first = !this.state.metrics.ch5EarthApproachConfirmed;
    this.state.metrics.ch5EarthApproachConfirmed = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-earth-approach');
      this.emit();
    }
  }

  public recordCh5FinalDiagnosticsCompleted(): void {
    const first = !this.state.metrics.ch5FinalDiagnosticsCompleted;
    this.state.metrics.ch5FinalDiagnosticsCompleted = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first || progressed) {
      this.markMutated('story-ch5-final-diagnostics');
      this.emit();
    }
  }

  public recordCh5EarthCommsEstablished(): void {
    const first = !this.state.metrics.ch5EarthCommsEstablished;
    this.state.metrics.ch5EarthCommsEstablished = true;
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onChapter5EarthCommsEstablished?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch5-earth-comms');
      this.emit();
    }
  }

  public recordCh5EarthArrivalCompleted(): void {
    const first = !this.state.metrics.ch5EarthArrivalCompleted;
    this.state.metrics.ch5EarthApproachConfirmed = true;
    this.state.metrics.ch5FinalDiagnosticsCompleted = true;
    this.state.metrics.ch5EarthCommsEstablished = true;
    this.state.metrics.ch5EarthArrivalCompleted = true;
    this.state.metrics.ch5CampaignCompleted = true;
    this.unlockDiscovery('disc_ch5_welcome_home', 'Earth Orbital Approach · Corridor 09-Alpha');
    const progressed = this.recomputeMissionObjectives(true);
    if (first) {
      this.callbacks.onCampaignCompleted?.();
    }
    if (first || progressed) {
      this.markMutated('story-ch5-campaign-completed');
      this.emit();
    }
  }

  public update(dt: number): void {
    if (dt <= 0) return;
    let changed = false;

    if (this.lowOxygenCooldown > 0) {
      this.lowOxygenCooldown = Math.max(0, this.lowOxygenCooldown - dt);
    }
    if (this.criticalOxygenCooldown > 0) {
      this.criticalOxygenCooldown = Math.max(0, this.criticalOxygenCooldown - dt);
    }

    if (this.activeDialogue) {
      this.activeDialogue.remainingSeconds -= dt;
      if (this.activeDialogue.remainingSeconds <= 0) {
        this.activeDialogue = null;
        this.promoteQueuedDialogue();
        changed = true;
      }
    }

    if (this.notification && this.notificationTimer > 0) {
      this.notificationTimer -= dt;
      if (this.notificationTimer <= 0) {
        this.notification = null;
        changed = true;
      }
    }

    if (changed) {
      this.emit();
    }
  }

  // --- Internal Progression Evaluation ---

  private evaluateObjectiveCount(obj: MissionObjectiveDefinition): number {
    const m = this.state.metrics;
    switch (obj.conditionKind) {
      case 'suit_diagnostic':
        return m.suitDiagnosticCompleted ? 1 : 0;
      case 'move_and_look':
        return m.distanceMoved >= 2.5 && m.cameraRotated ? 1 : 0;
      case 'mine_blocks':
        return Math.min(obj.targetCount, m.blocksMined);
      case 'collect_basalt':
        return Math.min(obj.targetCount, m.basaltCollected);
      case 'collect_crystals':
        return Math.min(obj.targetCount, m.crystalsCollected);
      case 'craft_item':
        return Math.min(obj.targetCount, m.itemsCrafted);
      case 'eva_safe_zone_cycle':
        return m.leftSafeZone && m.returnedToSafeZone ? 1 : 0;
      case 'build_shelter':
        return Math.min(obj.targetCount, m.baseStructuresBuilt);
      case 'inspect_spacecraft':
        return m.spacecraftInspected ? 1 : 0;
      case 'open_planetary_map':
        return m.planetaryMapOpened ? 1 : 0;
      case 'reach_outpost':
        return m.outpostDiscovered ? 1 : 0;
      case 'enter_outpost':
        return m.outpostEntered ? 1 : 0;
      case 'inspect_power_panel':
        return m.powerPanelInspected ? 1 : 0;
      case 'restore_aux_power':
        return m.auxiliaryPowerRestored ? 1 : 0;
      case 'recover_research_logs':
        return Math.min(obj.targetCount, m.researchLogsRecovered);
      case 'inspect_comms_array':
        return m.commsArrayInspected ? 1 : 0;
      case 'repair_comms_array':
        return m.commsArrayRepaired ? 1 : 0;
      case 'activate_comms_array':
        return m.commsArrayActivated ? 1 : 0;
      case 'unlock_sector_b':
        return m.sectorBUnlocked ? 1 : 0;
      case 'enter_drill_gallery':
        return m.drillGalleryEntered ? 1 : 0;
      case 'activate_complex_access':
        return m.complexAccessActivated ? 1 : 0;
      case 'restore_lab_power':
        return m.labPowerRestored ? 1 : 0;
      case 'archive_underground_logs':
        return Math.min(obj.targetCount, m.undergroundLogsArchived);
      case 'recover_nav_component':
        return m.navComponentRecovered ? 1 : 0;
      case 'repair_signal_receiver':
        return m.signalReceiverRepaired ? 1 : 0;
      case 'analyze_deep_frequency':
        return m.deepFrequencyAnalyzed ? 1 : 0;
      case 'restore_archive_power':
        return m.archivePowerRestored ? 1 : 0;
      case 'recover_lost_nav_core':
        return m.lostNavCoreRecovered ? 1 : 0;
      case 'surface_ori_debrief':
        return m.surfaceDebriefCompleted ? 1 : 0;
      case 'inspect_flight_diagnostics':
        return m.flightDiagnosticsRun ? 1 : 0;
      case 'decode_nav_archive':
        return m.navArchiveDecoded ? 1 : 0;
      case 'overhaul_propulsion':
        return m.propulsionRepaired ? 1 : 0;
      case 'test_propulsion':
        return m.propulsionTested ? 1 : 0;
      case 'establish_base_fuel_power':
        return m.baseFuelPowerVerified ? 1 : 0;
      case 'load_ship_fuel_cells':
        return Math.min(obj.targetCount, m.fuelCellsLoaded);
      case 'sync_outpost_orbital_comms':
        return m.orbitalCommsSynced ? 1 : 0;
      case 'install_launch_control':
        return m.launchControlInstalled ? 1 : 0;
      case 'verify_prelaunch_readiness':
        return m.preLaunchChecklistVerified ? 1 : 0;
      case 'complete_ch4_finale':
        return m.finaleSequenceCompleted ? 1 : 0;
      case 'ch5_confirm_departure':
        return m.ch5DepartureConfirmed ? 1 : 0;
      case 'ch5_complete_launch_ascent':
        return m.ch5LaunchSequenceCompleted ? 1 : 0;
      case 'ch5_inspect_ship_status':
        return m.ch5ShipStatusInspected ? 1 : 0;
      case 'ch5_monitor_life_support':
        return m.ch5LifeSupportMonitored ? 1 : 0;
      case 'ch5_check_nav_systems':
        return m.ch5NavSystemsChecked ? 1 : 0;
      case 'ch5_complete_engineering_task':
        return m.ch5EngineeringMaintenanceDone ? 1 : 0;
      case 'ch5_observe_viewport':
        return m.ch5ObservationWindowVisited ? 1 : 0;
      case 'ch5_inspect_comms_console':
        return m.ch5CommsConsoleInspected ? 1 : 0;
      case 'ch5_compare_archived_logs':
        return m.ch5ArchivedLogsCompared ? 1 : 0;
      case 'ch5_isolate_signal_source':
        return m.ch5SignalSourceIsolated ? 1 : 0;
      case 'ch5_diagnose_nav_conflict':
        return m.ch5NavigationConflictDiagnosed ? 1 : 0;
      case 'ch5_complete_course_correction':
        return m.ch5CourseCorrectionCompleted ? 1 : 0;
      case 'ch5_confirm_earth_approach':
        return m.ch5EarthApproachConfirmed ? 1 : 0;
      case 'ch5_complete_final_diagnostics':
        return m.ch5FinalDiagnosticsCompleted ? 1 : 0;
      case 'ch5_establish_earth_comms':
        return m.ch5EarthCommsEstablished ? 1 : 0;
      case 'ch5_complete_earth_return':
        return m.ch5EarthArrivalCompleted ? 1 : 0;
    }
  }

  private activateChapter2(triggerTransition: boolean): void {
    this.state.currentChapterId = 'ch2_silent_outpost';
    this.state.currentMissionId = 'ch2_m1_follow_signal';
    this.state.metrics.ch2SignalReceived = true;

    const firstCh2Intro = !this.state.chapterIntroSeenIds.includes(
      'ch2_silent_outpost'
    );
    if (triggerTransition && firstCh2Intro) {
      this.state.chapterIntroSeenIds.push('ch2_silent_outpost');
      this.activeChapterIntro = CHAPTER_BY_ID.ch2_silent_outpost;
      this.pushNotification(
        'mission_started',
        'CHAPTER 02 — THE SILENT OUTPOST',
        'Primary Objective: Locate the Abandoned Research Outpost'
      );
      this.callbacks.onChapter2Transition?.();
    }
  }

  private activateChapter3(triggerTransition: boolean): void {
    this.state.currentChapterId = 'ch3_beneath_the_ice';
    this.state.currentMissionId = 'ch3_m1_sealed_door';

    const firstCh3Intro = !this.state.chapterIntroSeenIds.includes(
      'ch3_beneath_the_ice'
    );
    if (triggerTransition && firstCh3Intro) {
      this.state.chapterIntroSeenIds.push('ch3_beneath_the_ice');
      this.activeChapterIntro = CHAPTER_BY_ID.ch3_beneath_the_ice;
      this.pushNotification(
        'mission_started',
        'CHAPTER 03 — BENEATH THE ICE',
        'Primary Objective: Unlock Sector-B Bulkhead in Outpost-04'
      );
      this.callbacks.onChapter3Transition?.();
    }
  }

  private activateChapter4(triggerTransition: boolean): void {
    this.state.currentChapterId = 'ch4_last_hope';
    this.state.currentMissionId = 'ch4_m1_route_back_home';

    const firstCh4Intro = !this.state.chapterIntroSeenIds.includes(
      'ch4_last_hope'
    );
    if (triggerTransition && firstCh4Intro) {
      this.state.chapterIntroSeenIds.push('ch4_last_hope');
      this.activeChapterIntro = CHAPTER_BY_ID.ch4_last_hope;
      this.pushNotification(
        'mission_started',
        'CHAPTER 04 — THE LAST HOPE',
        'Primary Objective: Run Spacecraft Diagnostics & Decode Navigation Core'
      );
      this.callbacks.onChapter4Transition?.();
    }
  }

  public activateChapter5(triggerTransition = true): void {
    this.state.currentChapterId = 'ch5_long_way_home';
    this.state.currentMissionId = 'ch5_m1_departure';

    const firstCh5Intro = !this.state.chapterIntroSeenIds.includes(
      'ch5_long_way_home'
    );
    if (triggerTransition && firstCh5Intro) {
      this.state.chapterIntroSeenIds.push('ch5_long_way_home');
      this.activeChapterIntro = CHAPTER_BY_ID.ch5_long_way_home;
      this.pushNotification(
        'mission_started',
        'CHAPTER 05 — THE LONG WAY HOME',
        'Primary Objective: Confirm Earth Trajectory & Ignite Main Thrusters'
      );
      this.triggerOriOnce('ori_ch5_departure_ready');
      this.callbacks.onChapter5Transition?.();
    }
  }

  private recomputeMissionObjectives(allowRewards: boolean): boolean {
    let anyProgress = false;

    // Loop allows chaining if multiple consecutive missions are already satisfied
    for (let guard = 0; guard < ALL_MISSIONS.length; guard++) {
      const missionId = this.state.currentMissionId;
      if (!missionId) break;
      const mission = MISSION_BY_ID[missionId];
      if (!mission) break;

      let allRequiredDone = true;
      for (const obj of mission.objectives) {
        const current = this.evaluateObjectiveCount(obj);
        if ((this.state.objectiveProgress[obj.id] ?? 0) !== current) {
          this.state.objectiveProgress[obj.id] = current;
          anyProgress = true;
        }
        if (!obj.optional && current < obj.targetCount) {
          allRequiredDone = false;
        }
      }

      if (!allRequiredDone) break;

      // Complete current mission!
      if (!this.state.completedMissionIds.includes(mission.id)) {
        this.state.completedMissionIds.push(mission.id);
        anyProgress = true;
      }

      if (allowRewards) {
        this.applyMissionRewards(mission);
        this.callbacks.onMissionCompleteSound?.();
      }

      if (mission.completionDialogueId) {
        this.triggerOriOnce(mission.completionDialogueId);
      }

      const chapterMissions =
        mission.chapterId === 'ch1_alone_on_nova7'
          ? CHAPTER_1_MISSIONS
          : mission.chapterId === 'ch2_silent_outpost'
            ? CHAPTER_2_MISSIONS
            : mission.chapterId === 'ch3_beneath_the_ice'
              ? CHAPTER_3_MISSIONS
              : mission.chapterId === 'ch4_last_hope'
                ? CHAPTER_4_MISSIONS
                : CHAPTER_5_MISSIONS;

      const nextMission = chapterMissions.find(
        (m) =>
          m.order === mission.order + 1 &&
          !this.state.completedMissionIds.includes(m.id)
      );

      if (nextMission) {
        this.state.currentMissionId = nextMission.id;
        if (allowRewards) {
          this.pushNotification(
            'mission_completed',
            `Mission Complete: ${mission.title}`,
            `Next: ${nextMission.title}`
          );
          if (nextMission.introDialogueId) {
            this.triggerOriOnce(nextMission.introDialogueId);
          }
        }
      } else if (mission.chapterId === 'ch1_alone_on_nova7') {
        // Chapter 1 completed -> Seamlessly transition into Chapter 2: The Silent Outpost!
        if (!this.state.chapterCompletedIds.includes('ch1_alone_on_nova7')) {
          this.state.chapterCompletedIds.push('ch1_alone_on_nova7');
        }
        this.completeTutorial('mission_completion');
        this.activateChapter2(allowRewards);
        anyProgress = true;
      } else if (mission.chapterId === 'ch2_silent_outpost') {
        // Chapter 2 completed -> Seamlessly transition into Chapter 3: Beneath the Ice!
        if (!this.state.chapterCompletedIds.includes('ch2_silent_outpost')) {
          this.state.chapterCompletedIds.push('ch2_silent_outpost');
        }
        this.activateChapter3(allowRewards);
        anyProgress = true;
      } else if (mission.chapterId === 'ch3_beneath_the_ice') {
        // Chapter 3 completed -> Seamlessly transition into Chapter 4: The Last Hope!
        if (!this.state.chapterCompletedIds.includes('ch3_beneath_the_ice')) {
          this.state.chapterCompletedIds.push('ch3_beneath_the_ice');
        }
        this.activateChapter4(allowRewards);
        anyProgress = true;
      } else if (mission.chapterId === 'ch4_last_hope') {
        // Chapter 4 completed -> Seamlessly transition into Chapter 5: The Long Way Home!
        if (!this.state.chapterCompletedIds.includes('ch4_last_hope')) {
          this.state.chapterCompletedIds.push('ch4_last_hope');
        }
        this.activateChapter5(allowRewards);
        anyProgress = true;
      } else if (mission.chapterId === 'ch5_long_way_home') {
        // Chapter 5 completed -> Final campaign completion!
        this.state.currentMissionId = null;
        if (!this.state.chapterCompletedIds.includes('ch5_long_way_home')) {
          this.state.chapterCompletedIds.push('ch5_long_way_home');
        }
        this.state.metrics.ch5CampaignCompleted = true;
        if (allowRewards) {
          this.pushNotification(
            'chapter_completed',
            'CAMPAIGN COMPLETE — THE LONG WAY HOME',
            'Aethelgard-IV Has Reached Earth Orbit · Welcome Home, Pilot'
          );
        }
        break;
      } else {
        this.state.currentMissionId = null;
        break;
      }
    }

    return anyProgress;
  }

  private applyMissionRewards(mission: MissionDefinition): void {
    if (mission.rewards.unlockJournalIds) {
      for (const jId of mission.rewards.unlockJournalIds) {
        this.unlockJournalEntry(jId, false);
      }
    }
    if (mission.rewards.grantItems && mission.rewards.grantItems.length > 0) {
      this.callbacks.onGrantItems?.(
        mission.rewards.grantItems.map((g) => ({
          itemId: g.itemId as ItemId,
          quantity: g.quantity,
        }))
      );
    }
  }

  private completeTutorial(id: TutorialStepId): boolean {
    if (this.replayedTutorialId === id) {
      this.replayedTutorialId = null;
    }
    if (this.state.tutorialCompletedIds.includes(id)) {
      return false;
    }
    this.state.tutorialCompletedIds.push(id);
    return true;
  }

  private unlockJournalEntry(id: string, notify: boolean): boolean {
    if (!JOURNAL_BY_ID[id]) return false;
    if (this.state.unlockedJournalIds.includes(id)) return false;
    this.state.unlockedJournalIds.push(id);
    if (notify) {
      const entry = JOURNAL_BY_ID[id];
      this.pushNotification(
        'journal_unlocked',
        entry.category === 'research_log' ? 'Research Log Unlocked' : 'Discovery Logged',
        entry.title
      );
    }
    return true;
  }

  private unlockDiscovery(journalId: string, locationName: string): boolean {
    let changed = false;
    if (!this.state.discoveredLocations.includes(locationName)) {
      this.state.discoveredLocations.push(locationName);
      changed = true;
    }
    if (this.unlockJournalEntry(journalId, true)) {
      changed = true;
    }
    return changed;
  }

  private triggerOriOnce(dialogueId: string): void {
    if (this.state.oriTriggeredIds.includes(dialogueId)) return;
    const def = ORI_DIALOGUES[dialogueId];
    if (!def) return;
    this.state.oriTriggeredIds.push(dialogueId);
    this.enqueueOriDialogue(def);
  }

  private enqueueOriDialogue(def: OriDialogueDefinition): void {
    if (this.activeDialogue && this.activeDialogue.id === def.id) return;
    if (this.dialogueQueue.some((q) => q.id === def.id)) return;

    if (!this.activeDialogue) {
      this.activateDialogue(def);
      return;
    }

    const activePriority = ORI_DIALOGUES[this.activeDialogue.id]?.priority ?? 1;
    if (def.priority > activePriority) {
      this.activateDialogue(def);
      return;
    }
    this.dialogueQueue.push(def);
  }

  private activateDialogue(def: OriDialogueDefinition): void {
    this.dialogueSeq++;
    this.activeDialogue = {
      id: def.id,
      speaker: def.speaker,
      channel: def.channel,
      text: def.text,
      tone: def.tone,
      remainingSeconds: def.durationSeconds,
      sequenceId: this.dialogueSeq,
    };
    this.callbacks.onOriToneSound?.(def.tone);
  }

  private promoteQueuedDialogue(): void {
    if (this.dialogueQueue.length === 0) return;
    const next = this.dialogueQueue.shift()!;
    this.activateDialogue(next);
  }

  private pushNotification(
    kind: MissionNotificationHud['kind'],
    title: string,
    subtitle: string
  ): void {
    this.notificationSeq++;
    this.notification = {
      id: this.notificationSeq,
      kind,
      title,
      subtitle,
    };
    this.notificationTimer = 5.2;
  }

  private resolveActiveTutorial(): TutorialDefinition | null {
    if (this.replayedTutorialId && TUTORIAL_BY_ID[this.replayedTutorialId]) {
      return TUTORIAL_BY_ID[this.replayedTutorialId];
    }

    if (this.state.metrics.onboardingSkipped) {
      return null;
    }

    for (const step of TUTORIAL_DEFINITIONS) {
      if (
        !this.state.tutorialCompletedIds.includes(step.id) &&
        !this.state.tutorialDismissedIds.includes(step.id)
      ) {
        return step;
      }
    }
    return null;
  }

  public getActiveMissionView(): ActiveMissionHudView | null {
    const missionId = this.state.currentMissionId;
    if (!missionId) return null;
    const def = MISSION_BY_ID[missionId];
    if (!def) return null;

    const objectives: MissionObjectiveProgressView[] = def.objectives.map((obj) => {
      const current = this.evaluateObjectiveCount(obj);
      return {
        id: obj.id,
        title: obj.title,
        hint: obj.hint,
        current,
        target: obj.targetCount,
        completed: current >= obj.targetCount,
        optional: Boolean(obj.optional),
      };
    });

    const required = objectives.filter((o) => !o.optional);
    return {
      id: def.id,
      chapterId: def.chapterId,
      title: def.title,
      description: def.description,
      objectives,
      completedRequiredCount: required.filter((o) => o.completed).length,
      totalRequiredCount: required.length,
    };
  }

  public getHudState(): StoryHudState {
    const chapter =
      CHAPTER_BY_ID[this.state.currentChapterId] ?? CHAPTER_BY_ID.ch1_alone_on_nova7;
    return {
      campaignTitle: CAMPAIGN_TITLE,
      settingName: SETTING_NAME,
      currentChapterId: chapter.id,
      currentChapterNumber: chapter.number,
      currentChapterTitle: chapter.title,
      chapterCompleted: this.state.chapterCompletedIds.includes(chapter.id),
      chapterCompletedIds: [...this.state.chapterCompletedIds],
      chapter3Unlocked: this.state.chapterCompletedIds.includes(
        'ch2_silent_outpost'
      ),
      chapter4Unlocked: this.state.chapterCompletedIds.includes(
        'ch3_beneath_the_ice'
      ),
      chapter5Unlocked: this.state.chapterCompletedIds.includes(
        'ch4_last_hope'
      ),
      campaignCompleted:
        this.state.chapterCompletedIds.includes('ch5_long_way_home') ||
        this.state.metrics.ch5CampaignCompleted,
      activeMission: this.getActiveMissionView(),
      completedMissionIds: [...this.state.completedMissionIds],
      unlockedJournalIds: [...this.state.unlockedJournalIds],
      discoveredLocations: [...this.state.discoveredLocations],
      activeTutorial: this.resolveActiveTutorial(),
      completedTutorialIds: [...this.state.tutorialCompletedIds],
      activeDialogue: this.activeDialogue ? { ...this.activeDialogue } : null,
      notification: this.notification ? { ...this.notification } : null,
      activeChapterIntro: this.activeChapterIntro,
      isJournalOpen: this.isJournalOpen,
      cinematicCompleted: this.state.cinematicCompleted,
      suitDiagnosticCompleted: this.state.metrics.suitDiagnosticCompleted,
    };
  }

  public static isValidChapterId(val: unknown): val is ChapterId {
    return typeof val === 'string' && val in CHAPTER_BY_ID;
  }

  public static isValidTutorialId(val: unknown): val is TutorialStepId {
    return typeof val === 'string' && val in TUTORIAL_BY_ID;
  }

  public static getAllTutorials(): ReadonlyArray<TutorialDefinition> {
    return TUTORIAL_DEFINITIONS;
  }

  public static getCampaignId(): typeof CAMPAIGN_ID {
    return CAMPAIGN_ID;
  }
}
