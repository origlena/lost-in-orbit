/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { migrateSavePayload } from './SaveMigration';
import { validateSaveGameV8, isValidSaveGameV8 } from './SaveValidator';
import { createDefaultStoryState } from '../story/CampaignData';
import { createDefaultOutpostState } from '../outpost/OutpostTypes';
import { createDefaultUndergroundState } from '../underground/UndergroundTypes';
import { createDefaultLaunchPrepState } from '../launch/LaunchPrepTypes';
import { createDefaultSpaceflightState } from '../spaceflight/SpaceflightSystem';
import { createDefaultAssistanceState } from '../assistance/AssistanceTypes';
import { createDefaultNavigationState } from '../navigation/NavigationTypes';
import { createDefaultResearchState } from '../research/ResearchTypes';
import { createDefaultStoryCodexState } from '../story/StoryCodex';
import { createDefaultCreatureState } from '../creatures/CreatureTypes';

test('SaveGameV8 Migration, Validation, and Creature Ecosystem Persistence', () => {
  const v7Payload = {
    schemaVersion: 7,
    metadata: {
      saveId: 'test-v7-save',
      slotId: 'primary-world',
      schemaVersion: 7,
      gameVersion: '1.0.0',
      seed: 12345,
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
    story: createDefaultStoryState(),
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    assistance: createDefaultAssistanceState(),
    navigation: createDefaultNavigationState(),
    research: createDefaultResearchState(),
    storyCodex: createDefaultStoryCodexState(),
  };

  const migration = migrateSavePayload(v7Payload);
  if (!migration.ok) {
    console.error('Migration errors:', migration.errors);
  }
  assert.equal(migration.ok, true);
  assert.equal(migration.migrated, true);
  assert.equal(migration.fromVersion, 7);
  assert.equal(migration.toVersion, 8);
  assert.equal(migration.save?.schemaVersion, 8);
  assert.ok(migration.save?.creatures);

  const validation = validateSaveGameV8(migration.save);
  if (!validation.valid) {
    console.error('Validation errors:', validation.errors);
  }
  assert.equal(validation.valid, true);
  assert.equal(isValidSaveGameV8(migration.save), true);
});
