import test from 'node:test';
import assert from 'node:assert/strict';
import { GameStateStore } from './GameStateStore';
import { CameraMode, GameState } from './types';

test('GameStateStore transitions cleanly across loading, menu, playing, and paused states', () => {
  const store = new GameStateStore();
  let notifications = 0;
  const unsub = store.subscribe(() => {
    notifications++;
  });

  assert.equal(store.getSnapshot().gameState, GameState.LOADING);
  store.setGameState(GameState.MENU);
  assert.equal(store.getSnapshot().gameState, GameState.MENU);
  store.setGameState(GameState.PLAYING);
  assert.equal(store.getSnapshot().gameState, GameState.PLAYING);
  store.setGameState(GameState.PAUSED);
  assert.equal(store.getSnapshot().gameState, GameState.PAUSED);
  // Setting the same state should be a no-op
  store.setGameState(GameState.PAUSED);
  assert.equal(notifications, 3);

  unsub();
});

test('GameStateStore toggles camera mode and deduplicates sub-integer coordinate telemetry', () => {
  const store = new GameStateStore();
  let notifications = 0;
  store.subscribe(() => {
    notifications++;
  });

  assert.equal(store.getSnapshot().cameraMode, CameraMode.THIRD_PERSON);
  const next = store.toggleCameraMode();
  assert.equal(next, CameraMode.FIRST_PERSON);
  assert.equal(store.getSnapshot().cameraMode, CameraMode.FIRST_PERSON);
  assert.equal(notifications, 1);

  // Initial coords are (0,0,0), grounded true -> sub-integer movement should not trigger re-render
  store.setPlayerTelemetry({ x: 0.2, y: 0.1, z: -0.3 }, true);
  assert.equal(notifications, 1);

  // Moving past integer boundary emits once
  store.setPlayerTelemetry({ x: 1.1, y: 7.0, z: -2.4 }, true);
  assert.equal(notifications, 2);
  assert.deepEqual(store.getSnapshot().playerCoords, { x: 1, y: 7, z: -2 });
});
