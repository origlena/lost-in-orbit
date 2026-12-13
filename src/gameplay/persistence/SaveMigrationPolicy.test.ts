/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { CameraMode } from '../../engine/types';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureId } from '../base/BaseTypes';
import { createDefaultCreatureState } from '../creatures/CreatureTypes';
import { createDefaultAssistanceState } from '../assistance/AssistanceTypes';
import { createDefaultLaunchPrepState } from '../launch/LaunchPrepTypes';
import { createDefaultNavigationState } from '../navigation/NavigationTypes';
import { createDefaultOutpostState } from '../outpost/OutpostTypes';
import { createDefaultResearchState } from '../research/ResearchTypes';
import { createDefaultSpaceflightState } from '../spaceflight/SpaceflightSystem';
import { createDefaultStoryState } from '../story/CampaignData';
import { createDefaultStoryCodexState } from '../story/StoryCodex';
import { createDefaultUndergroundState } from '../underground/UndergroundTypes';
import { SAVE_SCHEMA_VERSION, SaveGameV8 } from './PersistenceTypes';
import {
  assessSaveForNonVoxelMigration,
  classifyBaseStructurePrefab,
} from './SaveMigrationPolicy';

function createSampleV8Save(overrides: Partial<SaveGameV8> = {}): SaveGameV8 {
  const base: SaveGameV8 = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    metadata: {
      saveId: 'sample-v8-save',
      slotId: 'primary-world',
      schemaVersion: SAVE_SCHEMA_VERSION,
      gameVersion: '1.0.0',
      seed: 4242,
      createdAt: 1000,
      updatedAt: 2000,
      revision: 3,
    },
    player: {
      position: { x: 14.5, y: 11.0, z: -8.2 },
      yaw: 1.25,
      pitch: -0.15,
      bodyYaw: 1.2,
      cameraMode: CameraMode.THIRD_PERSON,
      health: 92,
      maxHealth: 100,
      oxygen: 84,
      maxOxygen: 100,
      equipment: { oxygenTank: null, suitMod: null },
      hasMinedOrCraftedComponents: true,
    },
    inventory: {
      version: 1,
      hotbarSize: 6,
      backpackSize: 18,
      selectedHotbarSlot: 0,
      slots: new Array(24).fill(null).map(() => ({ itemId: null, quantity: 0 })),
    },
    voxelModifications: [
      { wx: 5, wy: 7, wz: 2, blockType: VoxelBlockType.AIR },
      { wx: 6, wy: 8, wz: 2, blockType: VoxelBlockType.ALLOY_PLATE },
    ],
    portableLights: [],
    spaceship: { repairedSystems: [] },
    baseStructures: [
      {
        id: 'struct-floor-1',
        type: BaseStructureId.BASE_FLOOR,
        origin: { x: 10, y: 8, z: -10 },
        rotationQuarterTurns: 0,
        isPowered: true,
      },
      {
        id: 'struct-hab-1',
        type: BaseStructureId.HABITAT_MODULE,
        origin: { x: 12, y: 8, z: -10 },
        rotationQuarterTurns: 1,
        isPowered: false,
      },
    ],
    storageContainers: [],
    story: createDefaultStoryState(),
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    assistance: createDefaultAssistanceState(),
    navigation: createDefaultNavigationState(),
    research: createDefaultResearchState(),
    storyCodex: createDefaultStoryCodexState(),
    creatures: createDefaultCreatureState(),
  };

  return { ...base, ...overrides };
}

test('classifyBaseStructurePrefab maps all 7 BaseStructureId values deterministically', () => {
  assert.equal(classifyBaseStructurePrefab(BaseStructureId.BASE_FLOOR), 'modular_deck');
  assert.equal(classifyBaseStructurePrefab(BaseStructureId.BASE_WALL), 'modular_wall');
  assert.equal(classifyBaseStructurePrefab(BaseStructureId.BASE_DOORWAY), 'modular_doorway');
  assert.equal(
    classifyBaseStructurePrefab(BaseStructureId.STORAGE_CONTAINER),
    'storage_prop'
  );
  assert.equal(
    classifyBaseStructurePrefab(BaseStructureId.SOLAR_GENERATOR),
    'utility_generator'
  );
  assert.equal(
    classifyBaseStructurePrefab(BaseStructureId.HABITAT_MODULE),
    'habitat_prefab'
  );
  assert.equal(
    classifyBaseStructurePrefab(BaseStructureId.FUEL_CELL_STATION),
    'fuel_station_prefab'
  );
});

test('assessSaveForNonVoxelMigration leaves SaveGameV8 untouched, requires backup, and archives voxel edits safely', () => {
  const save = createSampleV8Save();
  const snapshotBefore = JSON.stringify(save);

  const plan = assessSaveForNonVoxelMigration(save);

  assert.equal(JSON.stringify(save), snapshotBefore);
  assert.equal(SAVE_SCHEMA_VERSION, 8);
  assert.equal(plan.sourceSchemaVersion, 8);
  assert.equal(plan.targetSchemaVersionPolicy, 'preserve_v8_in_stage_2_0a');
  assert.equal(plan.requiresPreMigrationBackup, true);
  assert.equal(plan.canMigrateLosslessly, false);

  assert.equal(plan.voxelModifications.totalEditsCount, 2);
  assert.equal(plan.voxelModifications.minedCount, 1);
  assert.equal(plan.voxelModifications.placedCount, 1);
  assert.equal(plan.voxelModifications.preservedInBackup, true);
  assert.equal(plan.voxelModifications.retentionMode, 'archived_read_only');

  assert.equal(plan.baseStructures.length, 2);
  assert.equal(plan.baseStructures[0].targetPrefab, 'modular_deck');
  assert.equal(plan.baseStructures[1].targetPrefab, 'habitat_prefab');
  assert.equal(plan.baseStructures[1].snapToTargetTerrainSurface, true);

  assert.equal(plan.playerRelocationPolicy.preserveYawPitch, true);
  assert.equal(plan.playerRelocationPolicy.regroundToSurfaceHeight, true);
  assert.equal(plan.playerRelocationPolicy.fallbackToLandingPodIfInvalid, true);
  assert.ok(plan.preservedSubsystems.includes('creatures'));
  assert.ok(plan.preservedSubsystems.includes('story_codex'));
  assert.equal(plan.warnings.length, 1);

  const cleanSave = createSampleV8Save({
    voxelModifications: [],
    spaceflight: {
      ...createDefaultSpaceflightState(),
      inSpaceflight: true,
    },
  });
  const cleanPlan = assessSaveForNonVoxelMigration(cleanSave);
  assert.equal(cleanPlan.canMigrateLosslessly, true);
  assert.equal(cleanPlan.playerRelocationPolicy.regroundToSurfaceHeight, false);
});
