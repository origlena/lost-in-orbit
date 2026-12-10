/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultNavigationState } from './NavigationTypes';
import { WaypointSystem } from './WaypointSystem';
import { ExplorationTracker } from './ExplorationTracker';
import { computeNavigationGuidance } from './NavigationGuidanceSystem';

test('WaypointSystem: creates, switches, and removes custom waypoints while preserving system waypoints', () => {
  const state = createDefaultNavigationState();
  const system = new WaypointSystem(state);

  const initialCount = system.getWaypoints().length;
  assert.ok(initialCount >= 1);
  assert.equal(system.getActiveWaypoint()?.id, 'landing_pod_wp');

  // Try to remove built-in system waypoint - should reject
  const removedBuiltIn = system.removeWaypoint('landing_pod_wp');
  assert.equal(removedBuiltIn, false);

  // Add custom waypoint
  const custom = system.addCustomWaypoint('Mineral Cache Alpha', { x: 45, y: 16, z: -30 }, 'surface');
  assert.equal(custom.name, 'Mineral Cache Alpha');
  assert.equal(custom.isCustom, true);
  assert.equal(system.getWaypoints().length, initialCount + 1);

  // Set active waypoint
  const switched = system.setActiveWaypoint(custom.id);
  assert.equal(switched, true);
  assert.equal(system.getActiveWaypoint()?.id, custom.id);

  // Rename custom waypoint
  const renamed = system.updateWaypointName(custom.id, 'Rich Iron Cache');
  assert.equal(renamed, true);
  assert.equal(system.getActiveWaypoint()?.name, 'Rich Iron Cache');

  // Remove custom waypoint
  const removedCustom = system.removeWaypoint(custom.id);
  assert.equal(removedCustom, true);
  assert.equal(system.getWaypoints().length, initialCount);
});

test('ExplorationTracker: logs chunk visits and discovers locations upon proximity', () => {
  const state = createDefaultNavigationState();
  const tracker = new ExplorationTracker(state);

  // Surface chunk exploration
  tracker.recordPosition({ x: 100, y: 16, z: 100 }, false);
  assert.equal(tracker.isChunkExplored(6, 6, false), true);
  assert.equal(tracker.isChunkExplored(6, 6, true), false);

  // Proximity location discovery
  // Landing pod is at (0, 16, 0)
  const discovered = tracker.recordPosition({ x: 2, y: 16, z: 2 }, false);
  const locations = tracker.getAllLocations();
  const landingPodLoc = locations.find((l) => l.id === 'landing_pod');
  assert.ok(landingPodLoc);
  assert.equal(landingPodLoc.discovered, true);
});

test('NavigationGuidanceSystem: accurately computes distance, heading, bearing, and layer delta', () => {
  const playerPos = { x: 0, y: 16, z: 0 };
  const targetWp = {
    id: 'test_wp',
    name: 'North Outpost',
    position: { x: 0, y: 16, z: -100 },
    layer: 'surface' as const,
    isCustom: false,
  };

  // Facing North (yaw = 0)
  const guidance = computeNavigationGuidance(playerPos, 0, targetWp, false);
  assert.ok(guidance);
  assert.equal(guidance.distance, 100);
  assert.equal(guidance.isSameLayer, true);
  assert.equal(guidance.bearingDegrees, 0);

  // Target below in underground layer
  const underWp = {
    id: 'vault_wp',
    name: 'Underground Vault',
    position: { x: 0, y: -20, z: 0 },
    layer: 'underground' as const,
    isCustom: false,
  };
  const underGuidance = computeNavigationGuidance(playerPos, 0, underWp, false);
  assert.ok(underGuidance);
  assert.equal(underGuidance.isSameLayer, false);
  assert.ok(underGuidance.statusText.includes('Target Below'));
});
