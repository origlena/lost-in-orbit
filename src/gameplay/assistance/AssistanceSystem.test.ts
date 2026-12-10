/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { AssistanceCoordinator } from './AssistanceCoordinator';
import { GameStateStore } from '../../engine/GameStateStore';

test('AssistanceCoordinator: handles preferences, dialogue queue, and contextual hints', () => {
  const coordinator = new AssistanceCoordinator();
  const state = coordinator.getState();
  assert.equal(state.preferences.hintsEnabled, true);
  assert.ok(state.history.length >= 1);

  // Add messages
  const msg = coordinator.addMessage('PLAYER', 'Need help with life support', 'SURVIVAL', 8);
  assert.equal(msg.speaker, 'PLAYER');
  assert.equal(coordinator.getState().history[0].text, 'Need help with life support');

  // Request contextual hint with mock HUD
  const store = new GameStateStore();
  const hud = store.getSnapshot();
  const hintText = coordinator.requestContextualHint(hud);
  assert.ok(hintText.length > 0);
  assert.ok(coordinator.getState().lastHintTimestamp > 0);

  // Update preferences
  coordinator.updatePreferences({ hintsEnabled: false });
  assert.equal(coordinator.getState().preferences.hintsEnabled, false);
});
