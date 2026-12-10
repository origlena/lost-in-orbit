/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CreatureDefinition,
  HabitatZone,
  LocomotionType,
  SpeciesId,
  ThreatLevel,
} from './CreatureTypes';

export const ALL_SPECIES_IDS: SpeciesId[] = [
  SpeciesId.GLIMMER,
  SpeciesId.FROST_CRAWLER,
  SpeciesId.ECHO_STALKER,
  SpeciesId.CRYSTAL_GUARDIAN,
  SpeciesId.AETHER_DRIFTER,
  SpeciesId.BURROWER,
  SpeciesId.SKY_RAY,
  SpeciesId.THE_ANCIENT,
];

export const CREATURE_REGISTRY: Record<SpeciesId, CreatureDefinition> = {
  [SpeciesId.GLIMMER]: {
    id: SpeciesId.GLIMMER,
    commonName: 'Bio-Crystalline Glimmer',
    scientificName: 'Pyrolucis crystallina',
    habitat: HabitatZone.CRYSTAL_FIELDS,
    preferredDepth: 'surface',
    locomotion: LocomotionType.FLOATING,
    threat: ThreatLevel.HARMLESS,
    diet: 'Resonant Geothermal Photons',
    baseSpeed: 2.4,
    scale: 1.0,
    boundingRadius: 0.75,
    bioluminescenceColor: '#38bdf8',
    description:
      'A delicate floating organism composed of energized crystal facets suspended around a glowing bioluminescent core.',
    behaviorNotes:
      'Curious and non-aggressive. Gently orbits crystal outcrops and recedes softly if startled by rapid sprinting.',
  },
  [SpeciesId.FROST_CRAWLER]: {
    id: SpeciesId.FROST_CRAWLER,
    commonName: 'Permafrost Crawler',
    scientificName: 'Cryoscutum serratus',
    habitat: HabitatZone.EQUATORIAL_BASIN,
    preferredDepth: 'surface',
    locomotion: LocomotionType.GROUND,
    threat: ThreatLevel.DEFENSIVE,
    diet: 'Regolith Silicates & Frost Lichen',
    baseSpeed: 3.1,
    scale: 1.0,
    boundingRadius: 0.85,
    bioluminescenceColor: '#60a5fa',
    description:
      'Armored hexapod scavenger adapted to NOVA-7 open plains with articulated frost-plated carapace and rattling dorsal spines.',
    behaviorNotes:
      'Normally passive when foraging, but raises luminous dorsal spines and emits a warning rattle if approached within 6 meters.',
  },
  [SpeciesId.ECHO_STALKER]: {
    id: SpeciesId.ECHO_STALKER,
    commonName: 'Subglacial Echo Stalker',
    scientificName: 'Nyctoacoustes velox',
    habitat: HabitatZone.FROZEN_CAVES,
    preferredDepth: 'subsurface',
    locomotion: LocomotionType.GROUND,
    threat: ThreatLevel.TERRITORIAL,
    diet: 'Cave Crustaceans & Thermal Spores',
    baseSpeed: 4.5,
    scale: 1.05,
    boundingRadius: 0.9,
    bioluminescenceColor: '#a855f7',
    description:
      'Blind subglacial prowler equipped with an acoustic resonance crest that triangulates mining vibrations and footsteps.',
    behaviorNotes:
      'Investigates loud mining tremors or heavy footsteps, yet recoils temporarily when exposed to bright suit headlamps.',
  },
  [SpeciesId.CRYSTAL_GUARDIAN]: {
    id: SpeciesId.CRYSTAL_GUARDIAN,
    commonName: 'Monolithic Crystal Guardian',
    scientificName: 'Litholithus custos',
    habitat: HabitatZone.CRYSTAL_FIELDS,
    preferredDepth: 'surface',
    locomotion: LocomotionType.GROUND,
    threat: ThreatLevel.DEFENSIVE,
    diet: 'Piezo-Mineral Synthesis',
    baseSpeed: 1.6,
    scale: 1.15,
    boundingRadius: 1.45,
    bioluminescenceColor: '#f59e0b',
    description:
      'Colossal lithotrophic creature whose dormant boulder silhouette blends seamlessly with crystal formations until disturbed.',
    behaviorNotes:
      'Rests motionless near crystal veins. Flares amber prism spires in warning when mining occurs within close proximity.',
  },
  [SpeciesId.AETHER_DRIFTER]: {
    id: SpeciesId.AETHER_DRIFTER,
    commonName: 'Atmospheric Aether Drifter',
    scientificName: 'Aetheromedusa borealis',
    habitat: HabitatZone.HIGH_CLIFFS,
    preferredDepth: 'aerial',
    locomotion: LocomotionType.FLOATING,
    threat: ThreatLevel.NEUTRAL,
    diet: 'Atmospheric Ionized Dust',
    baseSpeed: 1.8,
    scale: 1.1,
    boundingRadius: 1.05,
    bioluminescenceColor: '#34d399',
    description:
      'Buoyant medusa-like drifter carried along NOVA-7 thermal updrafts, trailing luminescent harmonic filaments.',
    behaviorNotes:
      'Maintains steady drifting arcs while broadcasting soft wind-chime frequencies audible across calm basins.',
  },
  [SpeciesId.BURROWER]: {
    id: SpeciesId.BURROWER,
    commonName: 'Permafrost Burrower',
    scientificName: 'Talpamorpha glacialis',
    habitat: HabitatZone.EQUATORIAL_BASIN,
    preferredDepth: 'surface',
    locomotion: LocomotionType.SUBTERRANEAN,
    threat: ThreatLevel.HARMLESS,
    diet: 'Frozen Root Nodules & Ice Worms',
    baseSpeed: 3.6,
    scale: 0.95,
    boundingRadius: 0.7,
    bioluminescenceColor: '#fbbf24',
    description:
      'Compact armored digger fitted with reinforced diamond-lattice foreclaws capable of slicing frozen regolith.',
    behaviorNotes:
      'Highly skittish. Rapidly tunnels below the frost crust whenever an astronaut approaches at close range.',
  },
  [SpeciesId.SKY_RAY]: {
    id: SpeciesId.SKY_RAY,
    commonName: 'High-Altitude Sky Ray',
    scientificName: 'Voliptera titanis',
    habitat: HabitatZone.HIGH_CLIFFS,
    preferredDepth: 'aerial',
    locomotion: LocomotionType.AERIAL,
    threat: ThreatLevel.NEUTRAL,
    diet: 'High-Atmosphere Plankton',
    baseSpeed: 6.8,
    scale: 1.25,
    boundingRadius: 1.6,
    bioluminescenceColor: '#0284c7',
    description:
      'Broad-winged aerodynamic glider soaring along upper mountain ridges and crater rims on smooth thermal currents.',
    behaviorNotes:
      'Follows wide sweeping patrol loops high above terrain ridges, issuing resonant long-distance gliding calls.',
  },
  [SpeciesId.THE_ANCIENT]: {
    id: SpeciesId.THE_ANCIENT,
    commonName: 'The Subglacial Ancient',
    scientificName: 'Aethelgardia primus',
    habitat: HabitatZone.SUBGLACIAL_ABYSS,
    preferredDepth: 'abyssal',
    locomotion: LocomotionType.FLOATING,
    threat: ThreatLevel.LEGENDARY,
    diet: 'Deep Core Geothermal Flux',
    baseSpeed: 2.0,
    scale: 1.0,
    boundingRadius: 3.5,
    bioluminescenceColor: '#0ea5e9',
    description:
      'An immense, ancient segmented leviathan drifting through the deepest subglacial cavern vaults beneath NOVA-7.',
    behaviorNotes:
      'Largely indifferent to human presence unless provoked; radiates deep sub-harmonic pulses echoing throughout Sector-B abyssal shafts.',
  },
};

export function getCreatureDefinition(speciesId: SpeciesId): CreatureDefinition {
  return CREATURE_REGISTRY[speciesId];
}
