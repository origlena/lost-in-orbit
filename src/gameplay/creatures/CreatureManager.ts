/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';
import {
  createDefaultCreatureState,
  CreatureInstance,
  CreaturePerception,
  CreatureState,
  SerializedCreatureState,
  SpeciesId,
} from './CreatureTypes';
import { getCreatureDefinition } from './CreatureRegistry';
import { CreatureStateMachine } from './CreatureStateMachine';
import { CreatureSpawnSystem } from './CreatureSpawnSystem';
import { CreatureMovementSystem } from './CreatureMovementSystem';

export interface CreatureManagerEvents {
  onSpeciesSighted?: (speciesId: SpeciesId) => void;
  onCreatureObserved?: (speciesId: SpeciesId) => void;
  onCreatureCallAudio?: (speciesId: SpeciesId, cueType: 'ambient' | 'warning' | 'flee' | 'chime', pos: Vec3) => void;
  onAncientEncounter?: () => void;
}

export class CreatureManager {
  private creatures: Map<string, CreatureInstance> = new Map();
  private state: SerializedCreatureState;
  private spawnSystem = new CreatureSpawnSystem();
  private perceptionTickTimer = 0;
  private readonly perceptionTickInterval = 0.15; // 6.6 Hz throttled perception update
  private events: CreatureManagerEvents;

  constructor(initialState?: SerializedCreatureState, events: CreatureManagerEvents = {}) {
    this.state = initialState ? structuredClone(initialState) : createDefaultCreatureState();
    this.events = events;
  }

  public setEvents(events: CreatureManagerEvents): void {
    this.events = events;
  }

  public getState(): SerializedCreatureState {
    return structuredClone(this.state);
  }

  public restoreState(savedState: SerializedCreatureState): void {
    this.state = structuredClone(savedState);
  }

  public getActiveCreatures(): CreatureInstance[] {
    return Array.from(this.creatures.values());
  }

  public getCreatureById(id: string): CreatureInstance | undefined {
    return this.creatures.get(id);
  }

  public spawnSpeciesAt(
    speciesId: SpeciesId,
    pos: Vec3,
    initialYaw = 0
  ): CreatureInstance {
    const instance = this.spawnSystem.createInstance(speciesId, pos, initialYaw);
    this.creatures.set(instance.id, instance);
    return instance;
  }

  public despawnCreatureById(id: string): boolean {
    return this.creatures.delete(id);
  }

  public recordSighting(speciesId: SpeciesId): boolean {
    const record = this.state.researchProgress[speciesId];
    let isNew = false;
    if (!record.sighted) {
      record.sighted = true;
      record.firstDiscoveredAt = Date.now();
      isNew = true;
    }
    if (!this.state.discoveredSpecies.includes(speciesId)) {
      this.state.discoveredSpecies.push(speciesId);
      isNew = true;
    }
    if (isNew) {
      this.events.onSpeciesSighted?.(speciesId);
    }
    return isNew;
  }

  public recordScan(speciesId: SpeciesId): boolean {
    this.recordSighting(speciesId);
    const record = this.state.researchProgress[speciesId];
    if (!record.scanned) {
      record.scanned = true;
      return true;
    }
    return false;
  }

  public recordObservation(speciesId: SpeciesId): boolean {
    this.recordSighting(speciesId);
    const record = this.state.researchProgress[speciesId];
    record.observationCount++;
    if (!record.observed) {
      record.observed = true;
      this.events.onCreatureObserved?.(speciesId);
      return true;
    }
    return false;
  }

  /**
   * Evaluates if a player's raycast crosshair hits a creature within maxDistance (default 8.0m)
   */
  public findCreatureUnderCrosshair(
    playerPos: Vec3,
    rayOrigin: Vec3,
    rayDirection: Vec3,
    maxDistance = 8.0
  ): CreatureInstance | null {
    let closestCreature: CreatureInstance | null = null;
    let closestDist = maxDistance;

    for (const creature of this.creatures.values()) {
      if (creature.burrowDepth > 0.8) continue; // underground burrowed cannot be targeted

      const def = getCreatureDefinition(creature.speciesId);
      const radius = def.boundingRadius * creature.scale;

      // Sphere intersection test with ray
      const ocX = creature.position.x - rayOrigin.x;
      const ocY = (creature.position.y + radius * 0.5) - rayOrigin.y;
      const ocZ = creature.position.z - rayOrigin.z;

      const proj = ocX * rayDirection.x + ocY * rayDirection.y + ocZ * rayDirection.z;
      if (proj < 0 || proj > closestDist) continue;

      const perpSq = (ocX * ocX + ocY * ocY + ocZ * ocZ) - (proj * proj);
      if (perpSq <= radius * radius) {
        closestDist = proj;
        closestCreature = creature;
      }
    }

    return closestCreature;
  }

  public update(
    dt: number,
    playerPos: Vec3,
    playerSpeed: number,
    isMining: boolean,
    isFlashlightOn: boolean,
    worldSeed: number,
    getSurfaceY: (x: number, z: number) => number
  ): void {
    // 1. Spawning and Despawning
    const existingList = Array.from(this.creatures.values());
    const { spawned, despawnIds } = this.spawnSystem.update(
      dt,
      playerPos,
      existingList,
      worldSeed,
      getSurfaceY
    );

    for (const id of despawnIds) {
      this.creatures.delete(id);
    }
    for (const creature of spawned) {
      this.creatures.set(creature.id, creature);
    }

    // 2. Throttled perception and FSM evaluation
    this.perceptionTickTimer += dt;
    const shouldTickFSM = this.perceptionTickTimer >= this.perceptionTickInterval;
    if (shouldTickFSM) {
      this.perceptionTickTimer = 0;
    }

    const soundVolume = isMining ? 1.0 : playerSpeed > 5.5 ? 0.85 : playerSpeed > 1.0 ? 0.4 : 0.1;
    const playerApproachingFast = playerSpeed > 5.0;

    for (const creature of this.creatures.values()) {
      // Movement runs every frame
      CreatureMovementSystem.updateMovement(creature, dt, playerPos, getSurfaceY);

      // Distance check to player
      const dx = playerPos.x - creature.position.x;
      const dy = playerPos.y - creature.position.y;
      const dz = playerPos.z - creature.position.z;
      const playerDistance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Proximity sighting check
      if (!creature.sightingDiscovered && playerDistance < 14.0) {
        creature.sightingDiscovered = true;
        this.recordSighting(creature.speciesId);

        if (creature.speciesId === SpeciesId.THE_ANCIENT && !this.state.ancientEncounterTriggered) {
          this.state.ancientEncounterTriggered = true;
          this.events.onAncientEncounter?.();
        }
      }

      // Ambient sound calls
      creature.ambientSoundTimer -= dt;
      if (creature.ambientSoundTimer <= 0) {
        creature.ambientSoundTimer = 6.0 + Math.random() * 8.0;
        if (playerDistance <= 25.0) {
          this.events.onCreatureCallAudio?.(
            creature.speciesId,
            creature.speciesId === SpeciesId.GLIMMER || creature.speciesId === SpeciesId.AETHER_DRIFTER
              ? 'chime'
              : 'ambient',
            creature.position
          );
        }
      }

      // FSM Evaluation
      if (shouldTickFSM) {
        const perception: CreaturePerception = {
          playerDistance,
          playerInLineOfSight: true,
          playerSoundVolume: soundVolume,
          playerFlashlightOn: isFlashlightOn,
          playerApproachingFast,
          timeInCurrentState: creature.stateTimer,
        };

        const result = CreatureStateMachine.evaluate(creature, perception, dt);
        if (result.stateChanged) {
          creature.state = result.nextState;
          creature.stateTimer = 0;
        }

        if (result.soundCueToPlay && playerDistance <= 30.0) {
          this.events.onCreatureCallAudio?.(
            creature.speciesId,
            result.soundCueToPlay,
            creature.position
          );
        }

        if (result.triggerDefensiveObserved && !creature.observedDefensiveAction) {
          creature.observedDefensiveAction = true;
          this.recordObservation(creature.speciesId);
        }
      }
    }
  }

  public clear(): void {
    this.creatures.clear();
  }
}
