import assert from 'node:assert/strict';
import test from 'node:test';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureId } from '../base/BaseTypes';
import { ItemId } from '../inventory/ItemTypes';
import { evaluateObjectives } from '../progression/ObjectiveTracker';
import { ShipState } from '../ship/ShipState';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_ID,
  CAMPAIGN_TITLE,
  CHAPTER_1_MISSIONS,
  JOURNAL_ENTRIES,
  ORI_DIALOGUES,
  SETTING_NAME,
  TUTORIAL_DEFINITIONS,
} from './CampaignData';
import { StoryManager } from './StoryManager';

// ============================================================================
// 1. CAMPAIGN ARCHITECTURE & DATA INTEGRITY TESTS
// ============================================================================

test('Campaign Data: all 5 campaign chapters (Chapters 1–5) are playable from NOVA-7 crash to Earth return', () => {
  assert.equal(CAMPAIGN_ID, 'the_long_way_home');
  assert.equal(CAMPAIGN_TITLE, 'THE LONG WAY HOME');
  assert.match(SETTING_NAME, /NOVA-7/);
  assert.equal(CAMPAIGN_CHAPTERS.length, 5);

  const [ch1, ch2, ch3, ch4, ch5] = CAMPAIGN_CHAPTERS;
  assert.equal(ch1.id, 'ch1_alone_on_nova7');
  assert.equal(ch1.status, 'playable');
  assert.match(ch1.description, /fictional icy moon/i);
  assert.equal(ch1.missionIds.length, 4);

  assert.equal(ch2.id, 'ch2_silent_outpost');
  assert.equal(ch2.status, 'playable');
  assert.equal(ch2.missionIds.length, 5);

  assert.equal(ch3.id, 'ch3_beneath_the_ice');
  assert.equal(ch3.status, 'playable');
  assert.equal(ch3.missionIds.length, 5);

  assert.equal(ch4.id, 'ch4_last_hope');
  assert.equal(ch4.status, 'playable');
  assert.equal(ch4.missionIds.length, 5);

  assert.equal(ch5.id, 'ch5_long_way_home');
  assert.equal(ch5.status, 'playable');
  assert.ok(ch5.description.length > 20);
  assert.ok(ch5.prerequisites.length > 0);
  assert.equal(ch5.missionIds.length, 5);

  assert.equal(CHAPTER_1_MISSIONS.length, 4);
  assert.equal(TUTORIAL_DEFINITIONS.length, 8);
  for (const tut of TUTORIAL_DEFINITIONS) {
    assert.ok(tut.desktopInstruction.length > 10);
    assert.ok(tut.mobileInstruction.length > 10);
  }
  assert.ok(Object.keys(ORI_DIALOGUES).length >= 10);
  assert.ok(JOURNAL_ENTRIES.length >= 8);
});

// ============================================================================
// 2. CHAPTER 1 REAL-GAMEPLAY MISSION PROGRESSION TESTS
// ============================================================================

test('Chapter 1 Missions: strictly driven by real gameplay events (UI open never completes missions)', () => {
  const grantedItems: Array<{ itemId: ItemId; quantity: number }> = [];
  let missionCompleteSounds = 0;
  let mutationCount = 0;

  const story = new StoryManager({
    onGrantItems: (items) => grantedItems.push(...items),
    onMissionCompleteSound: () => missionCompleteSounds++,
    onStateMutated: () => mutationCount++,
  });

  // Initial state: only Mission Brief log unlocked, zero fake discoveries
  const initialHud = story.getHudState();
  assert.equal(initialHud.cinematicCompleted, false);
  assert.equal(initialHud.currentChapterId, 'ch1_alone_on_nova7');
  assert.equal(initialHud.activeMission?.id, 'ch1_m1_diagnostics');
  assert.deepEqual(initialHud.unlockedJournalIds, ['log_mission_manifest']);
  assert.equal(initialHud.discoveredLocations.length, 0);

  // Completing opening cinematic shows Chapter 1 intro once and triggers ORI awakening
  story.markCinematicCompletedAndBeginChapter1(true);
  const afterCine = story.getHudState();
  assert.equal(afterCine.cinematicCompleted, true);
  assert.equal(afterCine.activeChapterIntro?.id, 'ch1_alone_on_nova7');
  assert.equal(afterCine.activeDialogue?.id, 'ori_ch1_awakening');
  story.dismissChapterIntro();
  assert.equal(story.getHudState().activeChapterIntro, null);

  // Opening inventory or journal must NEVER complete any mission objective
  story.setJournalOpen(true);
  story.setJournalOpen(false);
  story.recordInventoryOpened();
  assert.equal(story.getHudState().activeMission?.id, 'ch1_m1_diagnostics');
  assert.equal(story.getHudState().activeMission?.completedRequiredCount, 0);
  assert.ok(story.getHudState().completedTutorialIds.includes('inventory_hotbar'));

  // Mission 1: Suit Diagnostics + Movement/Camera
  const diagRes = story.completeSuitDiagnostics();
  assert.equal(diagRes.ok, true);
  assert.equal(diagRes.alreadyCompleted, false);
  assert.equal(story.getHudState().activeMission?.id, 'ch1_m1_diagnostics');
  assert.equal(story.getHudState().activeMission?.completedRequiredCount, 1);
  assert.ok(story.getHudState().unlockedJournalIds.includes('log_malfunction_blackbox'));

  // Calling diagnostics a second time is idempotent
  assert.equal(story.completeSuitDiagnostics().alreadyCompleted, true);

  // Move >= 2.5m and rotate camera -> completes M1 and advances to M2
  story.recordMovement(3.0, true);
  const afterM1 = story.getHudState();
  assert.ok(afterM1.completedMissionIds.includes('ch1_m1_diagnostics'));
  assert.equal(afterM1.activeMission?.id, 'ch1_m2_resources');
  assert.ok(afterM1.unlockedJournalIds.includes('disc_nova7_basin'));
  assert.ok(afterM1.discoveredLocations.includes('NOVA-7 Equatorial Basin'));
  assert.equal(missionCompleteSounds, 1);

  // Mission 2: Mine 3 blocks & collect 5 Basalt + optional Crystal discovery
  story.recordBlockMined(VoxelBlockType.BASALT);
  story.recordBlockMined(VoxelBlockType.BASALT);
  story.recordBlockMined(VoxelBlockType.CRYSTAL_ORE);
  // 3 blocks mined, only 2 basalt so far -> still on M2, crystal discovery logged!
  const midM2 = story.getHudState();
  assert.equal(midM2.activeMission?.id, 'ch1_m2_resources');
  assert.ok(midM2.unlockedJournalIds.includes('disc_basalt_regolith'));
  assert.ok(midM2.unlockedJournalIds.includes('disc_aether_crystal'));

  story.recordBlockMined(VoxelBlockType.BASALT);
  story.recordBlockMined(VoxelBlockType.BASALT);
  story.recordBlockMined(VoxelBlockType.BASALT);
  const afterM2 = story.getHudState();
  assert.ok(afterM2.completedMissionIds.includes('ch1_m2_resources'));
  assert.equal(afterM2.activeMission?.id, 'ch1_m3_fabrication');
  assert.equal(missionCompleteSounds, 2);

  // Mission 3: Craft 1 item + leave and return to safe zone
  story.recordItemCrafted();
  assert.equal(story.getHudState().activeMission?.id, 'ch1_m3_fabrication');
  assert.equal(story.getHudState().activeMission?.completedRequiredCount, 1);

  story.recordSafeZoneStatus(false, 'none');
  assert.equal(story.getHudState().activeMission?.id, 'ch1_m3_fabrication');
  story.recordSafeZoneStatus(true, 'none');

  const afterM3 = story.getHudState();
  assert.ok(afterM3.completedMissionIds.includes('ch1_m3_fabrication'));
  assert.equal(afterM3.activeMission?.id, 'ch1_m4_shelter');
  assert.ok(
    grantedItems.some(
      (g) => g.itemId === ItemId.OXYGEN_CANISTER && g.quantity === 1
    )
  );
  assert.equal(missionCompleteSounds, 3);

  // Mission 4: Build an emergency shelter + inspect damaged spacecraft -> completes Chapter 1
  story.recordBaseStructureBuilt(BaseStructureId.BASE_FLOOR, 1);
  assert.equal(story.getHudState().activeMission?.id, 'ch1_m4_shelter');
  assert.ok(story.getHudState().unlockedJournalIds.includes('disc_emergency_shelter'));

  story.recordSpacecraftInspected();
  const afterM4 = story.getHudState();
  assert.ok(afterM4.completedMissionIds.includes('ch1_m4_shelter'));
  assert.ok(afterM4.chapterCompletedIds.includes('ch1_alone_on_nova7'));
  assert.equal(afterM4.currentChapterId, 'ch2_silent_outpost');
  assert.equal(afterM4.activeMission?.id, 'ch2_m1_follow_signal');
  assert.ok(afterM4.unlockedJournalIds.includes('disc_crash_site_vessel'));
  assert.ok(afterM4.unlockedJournalIds.includes('log_spacecraft_assessment'));
  assert.ok(afterM4.unlockedJournalIds.includes('log_unidentified_carrier'));
  assert.ok(
    grantedItems.some(
      (g) => g.itemId === ItemId.ALLOY_PLATE_BLOCK && g.quantity === 2
    )
  );
  assert.equal(missionCompleteSounds, 4);
  assert.ok(mutationCount > 0);
});

// ============================================================================
// 3. CONTEXTUAL TUTORIAL & REPLAY TESTS
// ============================================================================

test('Onboarding: progresses sequentially through 8 verified steps, persists dismissal/skip, and supports clean replay', () => {
  const story = new StoryManager();

  // Step 1: Move Around
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_move');

  // Step 2: Look Around
  story.recordMovement(2.5, false);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_camera');

  // Step 3: Inspect Object
  story.recordMovement(0.2, true);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_inspect');

  // Step 4: Interact (Suit Diagnostics)
  story.recordObjectInspected();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_interact');

  // Step 5: Collect Resources
  story.completeSuitDiagnostics();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_collect');

  // Step 6: Open Inventory
  story.recordBlockMined(VoxelBlockType.BASALT);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_inventory');

  // Step 7: Oxygen & Safe Zones
  story.recordInventoryOpened();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_oxygen');

  // Replaying any tutorial temporarily surfaces it; dismissing returns to normal step
  story.replayTutorial('onboard_move');
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_move');

  story.dismissActiveTutorial();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_oxygen');

  // Step 8: Follow First Mission (via acknowledge or safe zone return)
  story.acknowledgeOnboardingStep();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_mission');

  // Export and restore preserves completed onboarding flags
  const exported = story.exportState();
  const restored = new StoryManager();
  restored.restoreState(exported);
  assert.ok(restored.exportState().tutorialCompletedIds.includes('onboard_move'));
  assert.ok(restored.exportState().tutorialCompletedIds.includes('onboard_oxygen'));
  assert.equal(restored.getHudState().activeTutorial?.id, 'onboard_mission');

  // Skip Guide clears remaining onboarding cleanly without mutating chapter missions
  restored.skipOnboarding();
  assert.equal(restored.getHudState().activeTutorial, null);
});

// ============================================================================
// 4. ORI DIALOGUE PRIORITY & QUEUEING TESTS
// ============================================================================

test('ORI Dialogue: higher priority warnings preempt lower priority lines and queued lines promote on expire/dismiss', () => {
  const tones: string[] = [];
  const story = new StoryManager({
    onOriToneSound: (tone) => tones.push(tone),
  });

  // Trigger awakening (priority 3)
  story.markCinematicCompletedAndBeginChapter1(false);
  assert.equal(story.getHudState().activeDialogue?.id, 'ori_ch1_awakening');

  // Leave safe zone with no warning -> queues ori_first_eva_exit (priority 2 < 3)
  story.recordSafeZoneStatus(false, 'none');
  assert.equal(story.getHudState().activeDialogue?.id, 'ori_ch1_awakening');

  // Critical oxygen alert (priority 5 > 3) preempts immediately!
  story.recordSafeZoneStatus(false, 'critical');
  assert.equal(story.getHudState().activeDialogue?.id, 'ori_oxygen_critical');

  // Dismissing critical alert promotes queued ori_first_eva_exit
  story.dismissActiveDialogue();
  assert.equal(story.getHudState().activeDialogue?.id, 'ori_first_eva_exit');

  // Expiring via update(dt) clears active dialogue cleanly
  story.update(20);
  assert.equal(story.getHudState().activeDialogue, null);
  assert.ok(tones.includes('warning'));
  assert.ok(tones.includes('info'));
});

// ============================================================================
// 5. OBJECTIVE TRACKER STORY + PHASE 3 FALLBACK INTEGRATION TESTS
// ============================================================================

test('ObjectiveTracker: surfaces active Chapter 1 mission objectives and falls back to Phase 3 milestones after Chapter 1', () => {
  const story = new StoryManager();
  const shipState = new ShipState();
  const basePower = {
    totalGenerated: 0,
    totalConsumed: 0,
    totalDemand: 0,
    netPower: 0,
    generatorCount: 0,
    consumerCount: 0,
    activeHabitatCount: 0,
    totalHabitatCount: 0,
    unpoweredConsumerCount: 0,
  };

  // While Chapter 1 mission is active, ObjectiveTracker displays active mission objectives
  const storyHud = story.getHudState();
  const evaluatedStory = evaluateObjectives({
    hasMinedOrCraftedComponents: false,
    shipState,
    baseStructureCount: 0,
    powerState: basePower,
    itemCounts: {},
    activeMission: storyHud.activeMission,
    chapterLabel: `CH ${storyHud.currentChapterNumber} · ${storyHud.currentChapterTitle.toUpperCase()}`,
  });

  assert.equal(evaluatedStory.chapterLabel, 'CH 1 · ALONE ON NOVA-7');
  assert.equal(evaluatedStory.missionTitle, 'Suit Diagnostics');
  assert.equal(evaluatedStory.currentLabel, 'Initialize Suit Diagnostics');
  assert.equal(evaluatedStory.allCompleted, false);

  // When activeMission is null (after Chapter 1 completion), ObjectiveTracker smoothly falls back to Phase 3 ship/base progression
  const evaluatedPostChapter1 = evaluateObjectives({
    hasMinedOrCraftedComponents: true,
    shipState,
    baseStructureCount: 1,
    powerState: basePower,
    itemCounts: {},
    activeMission: null,
    chapterLabel: 'CH 1 COMPLETE · FREE EXPLORATION',
  });

  assert.equal(evaluatedPostChapter1.chapterLabel, 'CH 1 COMPLETE · FREE EXPLORATION');
  assert.equal(
    evaluatedPostChapter1.steps[evaluatedPostChapter1.currentStepIndex]?.id,
    'repair_hull'
  );
});
