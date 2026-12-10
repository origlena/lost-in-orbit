/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../../engine/types';

export enum SpeciesId {
  GLIMMER = 'glimmer',
  FROST_CRAWLER = 'frost_crawler',
  ECHO_STALKER = 'echo_stalker',
  CRYSTAL_GUARDIAN = 'crystal_guardian',
  AETHER_DRIFTER = 'aether_drifter',
  BURROWER = 'burrower',
  SKY_RAY = 'sky_ray',
  THE_ANCIENT = 'the_ancient',
}

export enum CreatureState {
  IDLE = 'IDLE',
  PATROL = 'PATROL',
  INVESTIGATE = 'INVESTIGATE',
  DEFEND = 'DEFEND',
  FLEE = 'FLEE',
  BURROW = 'BURROW',
  REST = 'REST',
  DESPAWN = 'DESPAWN',
}

export enum HabitatZone {
  EQUATORIAL_BASIN = 'EQUATORIAL_BASIN',
  CRYSTAL_FIELDS = 'CRYSTAL_FIELDS',
  FROZEN_CAVES = 'FROZEN_CAVES',
  SUBGLACIAL_ABYSS = 'SUBGLACIAL_ABYSS',
  HIGH_CLIFFS = 'HIGH_CLIFFS',
}

export enum LocomotionType {
  GROUND = 'GROUND',
  FLOATING = 'FLOATING',
  AERIAL = 'AERIAL',
  SUBTERRANEAN = 'SUBTERRANEAN',
}

export enum ThreatLevel {
  HARMLESS = 'HARMLESS',
  NEUTRAL = 'NEUTRAL',
  DEFENSIVE = 'DEFENSIVE',
  TERRITORIAL = 'TERRITORIAL',
  LEGENDARY = 'LEGENDARY',
}

export interface CreatureDefinition {
  id: SpeciesId;
  commonName: string;
  scientificName: string;
  habitat: HabitatZone;
  preferredDepth: 'surface' | 'subsurface' | 'aerial' | 'abyssal';
  locomotion: LocomotionType;
  threat: ThreatLevel;
  diet: string;
  baseSpeed: number;
  scale: number;
  boundingRadius: number;
  bioluminescenceColor: string;
  description: string;
  behaviorNotes: string;
}

export interface CreaturePerception {
  playerDistance: number;
  playerInLineOfSight: boolean;
  playerSoundVolume: number;
  playerFlashlightOn: boolean;
  playerApproachingFast: boolean;
  timeInCurrentState: number;
}

export interface CreatureInstance {
  id: string;
  speciesId: SpeciesId;
  state: CreatureState;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  targetYaw: number;
  pitch: number;
  stateTimer: number;
  animTime: number;
  health: number;
  maxHealth: number;
  targetDestination: Vec3 | null;
  fleeVector: Vec3 | null;
  burrowDepth: number;
  scale: number;
  ambientSoundTimer: number;
  sightingDiscovered: boolean;
  observedDefensiveAction: boolean;
}

export interface SpeciesResearchRecord {
  sighted: boolean;
  scanned: boolean;
  observed: boolean;
  observationCount: number;
  firstDiscoveredAt?: number;
}

export interface SerializedCreatureState {
  discoveredSpecies: SpeciesId[];
  researchProgress: Record<SpeciesId, SpeciesResearchRecord>;
  ancientEncounterTriggered: boolean;
}

export function createDefaultCreatureState(): SerializedCreatureState {
  const researchProgress = {} as Record<SpeciesId, SpeciesResearchRecord>;
  for (const species of Object.values(SpeciesId)) {
    researchProgress[species] = {
      sighted: false,
      scanned: false,
      observed: false,
      observationCount: 0,
    };
  }
  return {
    discoveredSpecies: [],
    researchProgress,
    ancientEncounterTriggered: false,
  };
}
