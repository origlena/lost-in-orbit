/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { SpeciesId, CreatureState, HabitatZone } from './CreatureTypes';
import { CREATURE_REGISTRY, getCreatureDefinition } from './CreatureRegistry';
import { CreatureStateMachine } from './CreatureStateMachine';
import { CreatureHabitatSystem } from './CreatureHabitatSystem';
import { CreatureSpawnSystem } from './CreatureSpawnSystem';
import { CreatureManager } from './CreatureManager';

test('Creature Registry: all 8 species are fully defined with valid specs', () => {
  const allSpecies = Object.values(SpeciesId);
  assert.equal(allSpecies.length, 8);
  for (const speciesId of allSpecies) {
    const def = getCreatureDefinition(speciesId);
    assert.ok(def);
    assert.equal(def.id, speciesId);
    assert.ok(def.commonName.length > 0);
    assert.ok(def.scientificName.length > 0);
    assert.ok(def.baseSpeed > 0);
  }
});

test('Habitat System: classifies positions and safe zones correctly', () => {
  assert.equal(CreatureHabitatSystem.classifyZone({ x: 0, y: 5, z: 0 }), HabitatZone.EQUATORIAL_BASIN);
  assert.equal(CreatureHabitatSystem.classifyZone({ x: 50, y: 5, z: -50 }), HabitatZone.CRYSTAL_FIELDS);
  assert.equal(CreatureHabitatSystem.classifyZone({ x: 0, y: -5, z: 0 }), HabitatZone.FROZEN_CAVES);
  assert.equal(CreatureHabitatSystem.classifyZone({ x: 155, y: -22, z: -250 }), HabitatZone.SUBGLACIAL_ABYSS);

  // Landing Pod is excluded
  assert.equal(CreatureHabitatSystem.isSafeZoneExcluded({ x: 0, y: 6, z: 0 }), true);
  // Open plain is not excluded
  assert.equal(CreatureHabitatSystem.isSafeZoneExcluded({ x: 25, y: 6, z: 25 }), false);
});

test('Creature State Machine: evaluates defensive and flee transitions', () => {
  const spawnSystem = new CreatureSpawnSystem();
  const crawler = spawnSystem.createInstance(SpeciesId.FROST_CRAWLER, { x: 0, y: 0, z: 0 });
  assert.equal(crawler.state, CreatureState.IDLE);

  // Player approaches within warning radius (6.0m)
  const res1 = CreatureStateMachine.evaluate(
    crawler,
    {
      playerDistance: 5.0,
      playerInLineOfSight: true,
      playerSoundVolume: 0.4,
      playerFlashlightOn: false,
      playerApproachingFast: false,
      timeInCurrentState: 1.0,
    },
    0.1
  );
  assert.equal(res1.nextState, CreatureState.DEFEND);
  assert.equal(res1.triggerDefensiveObserved, true);
});

test('Creature Manager: records sighting, scanning, and observation progression', () => {
  const manager = new CreatureManager();
  const stateBefore = manager.getState();
  assert.equal(stateBefore.discoveredSpecies.includes(SpeciesId.GLIMMER), false);

  manager.recordSighting(SpeciesId.GLIMMER);
  const stateAfter = manager.getState();
  assert.ok(stateAfter.discoveredSpecies.includes(SpeciesId.GLIMMER));
  assert.equal(stateAfter.researchProgress[SpeciesId.GLIMMER].sighted, true);

  manager.recordScan(SpeciesId.GLIMMER);
  assert.equal(manager.getState().researchProgress[SpeciesId.GLIMMER].scanned, true);

  manager.recordObservation(SpeciesId.GLIMMER);
  assert.equal(manager.getState().researchProgress[SpeciesId.GLIMMER].observed, true);
});
