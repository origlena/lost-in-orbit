/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultResearchState } from './ResearchTypes';
import { ResearchDatabase } from './ResearchDatabase';
import { ResearchScanner, SCAN_MAX_DISTANCE } from './ResearchScanner';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { createDefaultStoryCodexState } from '../story/StoryCodex';

test('ResearchDatabase: unlocks catalog entries and reflects discovery status', () => {
  const state = createDefaultResearchState();
  const db = new ResearchDatabase(state);

  const entries = db.getEntries();
  assert.ok(entries.length >= 4);

  // Initial defaults
  assert.equal(db.isUnlocked('res_landing_pod'), true);
  assert.equal(db.isUnlocked('res_crystal'), false);

  // Unlock crystal
  const unlocked = db.unlockEntry('res_crystal');
  assert.equal(unlocked, true);
  assert.equal(db.isUnlocked('res_crystal'), true);

  // Duplicate unlock returns false
  assert.equal(db.unlockEntry('res_crystal'), false);
});

test('ResearchScanner: respects 8m range limit, identifies deposits, and records discoveries', () => {
  const state = createDefaultResearchState();
  const db = new ResearchDatabase(state);
  const scanner = new ResearchScanner(db);

  const playerPos = { x: 0, y: 16, z: 0 };

  // 1. Target out of range (> 8m)
  const farTarget = {
    kind: 'block' as const,
    coords: { x: 0, y: 16, z: 15 }, // 15m away
    blockType: VoxelBlockType.CRYSTAL_ORE,
  };
  const farResult = scanner.scan(playerPos, farTarget);
  assert.equal(farResult.ok, false);
  assert.equal(farResult.error, 'OUT_OF_RANGE');

  // 2. Target within range (<= 8m)
  const validTarget = {
    kind: 'block' as const,
    coords: { x: 0, y: 16, z: 4 }, // 4m away
    blockType: VoxelBlockType.CRYSTAL_ORE,
  };
  const validResult = scanner.scan(playerPos, validTarget);
  assert.equal(validResult.ok, true);
  assert.equal(validResult.newlyDiscovered, true);
  assert.equal(validResult.entry?.id, 'res_crystal');
  assert.equal(db.isUnlocked('res_crystal'), true);

  // 3. Scan again - should detect already scanned
  const repeatResult = scanner.scan(playerPos, validTarget);
  assert.equal(repeatResult.ok, true);
  assert.equal(repeatResult.alreadyScanned, true);
  assert.equal(repeatResult.newlyDiscovered, false);
});

test('StoryCodex: provides narrative lore entries and initializes with Nova-7 and Helios-Four unlocked', () => {
  const state = createDefaultStoryCodexState();
  assert.ok(state.unlockedCodexIds.includes('codex_nova7'));
  assert.ok(state.unlockedCodexIds.includes('codex_helios_four'));
  // Later story discoveries like the lost core or vance are locked initially
  assert.equal(state.unlockedCodexIds.includes('codex_nav_core'), false);
});
