/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import {
  CreatureInstance,
  CreatureState,
  LocomotionType,
  SpeciesId,
} from './CreatureTypes';
import { getCreatureDefinition } from './CreatureRegistry';
import {
  CreatureHabitatSystem,
  HABITAT_SPECIES_MAPPING,
} from './CreatureHabitatSystem';

export const MAX_CREATURE_POPULATION = 18;
export const CREATURE_DESPAWN_DISTANCE = 65.0;
export const CREATURE_MIN_SPAWN_DIST = 18.0;
export const CREATURE_MAX_SPAWN_DIST = 46.0;

function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

export class CreatureSpawnSystem {
  private spawnCounter = 0;
  private spawnCooldownTimer = 0;

  public createInstance(
    speciesId: SpeciesId,
    pos: Vec3,
    initialYaw = 0
  ): CreatureInstance {
    this.spawnCounter++;
    const def = getCreatureDefinition(speciesId);
    let initialState = CreatureState.IDLE;
    if (speciesId === SpeciesId.CRYSTAL_GUARDIAN) {
      initialState = CreatureState.REST;
    } else if (speciesId === SpeciesId.SKY_RAY || speciesId === SpeciesId.THE_ANCIENT) {
      initialState = CreatureState.PATROL;
    }

    return {
      id: `creature_${speciesId}_${Date.now()}_${this.spawnCounter}`,
      speciesId,
      state: initialState,
      position: { x: pos.x, y: pos.y, z: pos.z },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: initialYaw,
      targetYaw: initialYaw,
      pitch: 0,
      stateTimer: 0,
      animTime: 0,
      health: 100,
      maxHealth: 100,
      targetDestination: null,
      fleeVector: null,
      burrowDepth: 0,
      scale: def.scale,
      ambientSoundTimer: 2.0 + Math.random() * 5.0,
      sightingDiscovered: false,
      observedDefensiveAction: false,
    };
  }

  public update(
    dt: number,
    playerPos: Vec3,
    existingCreatures: CreatureInstance[],
    worldSeed: number,
    getSurfaceY: (x: number, z: number) => number,
    maxPopulation = MAX_CREATURE_POPULATION
  ): { spawned: CreatureInstance[]; despawnIds: string[] } {
    const despawnIds: string[] = [];
    const spawned: CreatureInstance[] = [];

    this.spawnCooldownTimer -= dt;

    // 1. Identify despawn candidates
    const zone = CreatureHabitatSystem.classifyZone(playerPos);
    for (const creature of existingCreatures) {
      const dx = creature.position.x - playerPos.x;
      const dy = creature.position.y - playerPos.y;
      const dz = creature.position.z - playerPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (creature.state === CreatureState.DESPAWN) {
        despawnIds.push(creature.id);
        continue;
      }

      // Keep The Ancient alive as long as player is in the subglacial abyss
      if (creature.speciesId === SpeciesId.THE_ANCIENT) {
        if (playerPos.y > -10) {
          despawnIds.push(creature.id);
        }
        continue;
      }

      if (distSq > CREATURE_DESPAWN_DISTANCE * CREATURE_DESPAWN_DISTANCE) {
        despawnIds.push(creature.id);
      }
    }

    const activeCount = existingCreatures.length - despawnIds.length;

    // 2. Dedicated ancient encounter check in subglacial abyss
    if (playerPos.y <= -18 && zone === 'SUBGLACIAL_ABYSS' as any) {
      const hasAncient = existingCreatures.some(
        (c) => c.speciesId === SpeciesId.THE_ANCIENT && !despawnIds.includes(c.id)
      );
      if (!hasAncient) {
        const ancient = this.createInstance(
          SpeciesId.THE_ANCIENT,
          { x: 155, y: -26, z: -250 },
          Math.PI / 4
        );
        spawned.push(ancient);
        return { spawned, despawnIds };
      }
    }

    // 3. Ambient ecosystem spawning
    if (activeCount < maxPopulation && this.spawnCooldownTimer <= 0) {
      this.spawnCooldownTimer = 2.5; // check every 2.5s

      // Sample a candidate position in the annular ring around the player
      const seedVal = worldSeed + this.spawnCounter * 97 + Math.floor(playerPos.x) * 13 + Math.floor(playerPos.z) * 31;
      const angle = seededRandom(seedVal) * Math.PI * 2;
      const distance = CREATURE_MIN_SPAWN_DIST + seededRandom(seedVal + 1) * (CREATURE_MAX_SPAWN_DIST - CREATURE_MIN_SPAWN_DIST);
      const candX = Math.round(playerPos.x + Math.cos(angle) * distance);
      const candZ = Math.round(playerPos.z + Math.sin(angle) * distance);

      const surfaceY = getSurfaceY(candX, candZ);
      const candPos: Vec3 = { x: candX, y: playerPos.y <= 0 ? playerPos.y : surfaceY, z: candZ };

      if (!CreatureHabitatSystem.isSafeZoneExcluded(candPos)) {
        const targetZone = CreatureHabitatSystem.classifyZone(candPos);
        const speciesCandidates = HABITAT_SPECIES_MAPPING[targetZone] || [SpeciesId.FROST_CRAWLER];

        const speciesIndex = Math.floor(seededRandom(seedVal + 2) * speciesCandidates.length);
        const chosenSpecies = speciesCandidates[speciesIndex];

        // Never duplicate The Ancient via standard ambient spawn
        if (chosenSpecies !== SpeciesId.THE_ANCIENT) {
          const def = getCreatureDefinition(chosenSpecies);
          let spawnY = surfaceY;

          if (def.locomotion === LocomotionType.FLOATING) {
            spawnY = surfaceY + 1.2 + seededRandom(seedVal + 3) * 1.5;
          } else if (def.locomotion === LocomotionType.AERIAL) {
            spawnY = Math.max(surfaceY + 16, 22) + seededRandom(seedVal + 3) * 8;
          } else if (playerPos.y <= 0) {
            // Underground cave height
            spawnY = playerPos.y;
          }

          const spawnedInstance = this.createInstance(
            chosenSpecies,
            { x: candX, y: spawnY, z: candZ },
            angle + Math.PI
          );
          spawned.push(spawnedInstance);
        }
      }
    }

    return { spawned, despawnIds };
  }
}
