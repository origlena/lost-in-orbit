/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { ShipState } from '../ship/ShipState';
import { evaluateObjectives } from '../progression/ObjectiveTracker';
import { validateSaveGameV8 } from '../persistence/SaveValidator';
import { migrateSavePayload } from '../persistence/SaveMigration';
import { createDefaultOutpostState } from '../outpost/OutpostTypes';
import { createDefaultUndergroundState } from '../underground/UndergroundTypes';
import { createDefaultLaunchPrepState } from '../launch/LaunchPrepTypes';
import { createDefaultSpaceflightState } from '../spaceflight/SpaceflightSystem';
import { createDefaultAssistanceState } from '../assistance/AssistanceTypes';
import { createDefaultNavigationState } from '../navigation/NavigationTypes';
import { createDefaultResearchState } from '../research/ResearchTypes';
import { createDefaultStoryCodexState } from './StoryCodex';
import { createDefaultStoryState, TUTORIAL_DEFINITIONS } from './CampaignData';
import { StoryManager } from './StoryManager';

test('Onboarding sequence walks cleanly through all 8 verified steps and supports Skip Guide', () => {
  const story = new StoryManager();
  story.resetForNewCampaign(true);
  story.markCinematicCompletedAndBeginChapter1(false);

  assert.equal(TUTORIAL_DEFINITIONS.length, 8);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_move');

  // 1. Move >= 2.0m completes Move Around -> reveals Look Around
  story.recordMovement(2.2, false);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_camera');

  // 2. Camera rotation completes Look Around -> reveals Inspect Object
  story.recordMovement(0, true);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_inspect');

  // 3. Target raycast inspection completes Inspect Object -> reveals Interact [F]
  story.recordObjectInspected();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_interact');

  // 4. Suit diagnostics [F] completes Interact [F] -> reveals Collect Resources
  story.completeSuitDiagnostics();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_collect');

  // 5. Mining Basalt completes Collect Resources -> reveals Open Cargo [E]
  story.recordBlockMined(VoxelBlockType.BASALT);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_inventory');

  // 6. Opening Cargo [E] completes Open Cargo -> reveals Oxygen & Safe Zones
  story.recordInventoryOpened();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_oxygen');

  // 7. Acknowledging Oxygen step completes Oxygen -> reveals Follow First Mission
  story.acknowledgeOnboardingStep();
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_mission');

  // 8. Inspecting Aethelgard-IV completes Follow First Mission -> onboarding done
  story.recordSpacecraftInspected();
  assert.equal(story.getHudState().activeTutorial, null);

  // Skip Guide dismisses active onboarding cleanly on fresh run
  story.resetForNewCampaign(true);
  story.markCinematicCompletedAndBeginChapter1(false);
  assert.equal(story.getHudState().activeTutorial?.id, 'onboard_move');
  story.skipOnboarding();
  assert.equal(story.getHudState().activeTutorial, null);
});

test('ObjectiveTracker provides clear action targetLabel and hint for Chapter 1 startup', () => {
  const story = new StoryManager();
  story.resetForNewCampaign(true);
  story.markCinematicCompletedAndBeginChapter1(false);

  const hud = story.getHudState();
  const obj = evaluateObjectives({
    hasMinedOrCraftedComponents: false,
    shipState: new ShipState(),
    baseStructureCount: 0,
    powerState: {
      generatorCount: 0,
      totalGenerated: 0,
      totalDemand: 0,
      totalConsumed: 0,
      netPower: 0,
      activeHabitatCount: 0,
      totalHabitatCount: 0,
      activeFuelStationCount: 0,
    },
    itemCounts: {},
    activeMission: hud.activeMission,
    chapterLabel: 'CH 1 · ALONE ON NOVA-7',
  });

  assert.equal(obj.currentLabel, 'Initialize Suit Diagnostics');
  assert.equal(obj.targetLabel, 'Landing Pod Console · Press [F]');
  assert.ok(obj.currentHint.includes('[F]'));
});

test('SaveValidator preserves backward compatibility for V8 saves without new onboarding metric flags', () => {
  const story = createDefaultStoryState();
  delete story.metrics.objectInspected;
  delete story.metrics.inventoryOpened;
  delete story.metrics.oxygenUnderstood;
  delete story.metrics.onboardingSkipped;

  const legacyV7 = {
    schemaVersion: 7,
    metadata: {
      saveId: 'legacy-compat',
      slotId: 'primary-world',
      schemaVersion: 7,
      gameVersion: '1.0.0',
      seed: 44209,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      revision: 1,
    },
    player: {
      position: { x: 0.5, y: 6, z: 1.5 },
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
    assistance: createDefaultAssistanceState(),
    navigation: createDefaultNavigationState(),
    research: createDefaultResearchState(),
    storyCodex: createDefaultStoryCodexState(),
  };

  const migrated = migrateSavePayload(legacyV7);
  assert.equal(migrated.ok, true);
  assert.ok(migrated.save);
  const validation = validateSaveGameV8(migrated.save);
  assert.equal(validation.valid, true);
});
