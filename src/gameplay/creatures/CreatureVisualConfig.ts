/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LocomotionType, SpeciesId } from './CreatureTypes';

export interface CreatureVisualSpec {
  speciesId: SpeciesId;
  assetId: string;
  url: string;
  estimatedMemoryBytes: number;
  locomotion: LocomotionType;
  requiredBones: readonly string[];
  expectedClips: readonly string[];
  defaultIdleClip: string;
  /** Ordered fallback chain if a requested clip is absent on a custom or partial rig. */
  clipFallbacks: Record<string, readonly string[]>;
  /** Expected unscaled bounding-box sanity limits (meters). */
  minBoundsHeight: number;
  maxBoundsHeight: number;
  minBoundsSpan: number;
  maxBoundsSpan: number;
  /** Whether a soft ground contact shadow disc should sit under the creature. */
  useContactShadow: boolean;
  contactShadowRadius: number;
  /** Material name prefix/match for dynamic bioluminescent emissive pulsing. */
  emissiveMaterialNames: readonly string[];
  /** Base crossfade duration between animation states (seconds). */
  defaultFadeSeconds: number;
}

export const CREATURE_ASSET_IDS: Record<SpeciesId, string> = {
  [SpeciesId.GLIMMER]: 'creature_glimmer',
  [SpeciesId.FROST_CRAWLER]: 'creature_frost_crawler',
  [SpeciesId.ECHO_STALKER]: 'creature_echo_stalker',
  [SpeciesId.CRYSTAL_GUARDIAN]: 'creature_crystal_guardian',
  [SpeciesId.AETHER_DRIFTER]: 'creature_aether_drifter',
  [SpeciesId.BURROWER]: 'creature_burrower',
  [SpeciesId.SKY_RAY]: 'creature_sky_ray',
  [SpeciesId.THE_ANCIENT]: 'creature_the_ancient',
};

export const CREATURE_VISUAL_SPECS: Record<SpeciesId, CreatureVisualSpec> = {
  [SpeciesId.GLIMMER]: {
    speciesId: SpeciesId.GLIMMER,
    assetId: 'creature_glimmer',
    url: '/assets/creatures/creature_glimmer.glb',
    estimatedMemoryBytes: 123_992,
    locomotion: LocomotionType.FLOATING,
    requiredBones: ['Root', 'Core', 'InnerRing', 'OuterRing'],
    expectedClips: ['Idle', 'Hover', 'Drift', 'Discovery'],
    defaultIdleClip: 'Idle',
    clipFallbacks: {
      Idle: ['Hover', 'Drift'],
      Hover: ['Idle', 'Drift'],
      Drift: ['Hover', 'Idle'],
      Discovery: ['Hover', 'Idle'],
    },
    minBoundsHeight: 0.4,
    maxBoundsHeight: 2.0,
    minBoundsSpan: 0.4,
    maxBoundsSpan: 2.2,
    useContactShadow: false,
    contactShadowRadius: 0.45,
    emissiveMaterialNames: ['GlimmerPlasmaCore', 'GlimmerShardFacet', 'GlimmerHaloAccent'],
    defaultFadeSeconds: 0.25,
  },
  [SpeciesId.FROST_CRAWLER]: {
    speciesId: SpeciesId.FROST_CRAWLER,
    assetId: 'creature_frost_crawler',
    url: '/assets/creatures/creature_frost_crawler.glb',
    estimatedMemoryBytes: 318_344,
    locomotion: LocomotionType.GROUND,
    requiredBones: ['Root', 'Thorax', 'Abdomen', 'Head', 'Spines', 'Leg_FL', 'Leg_FR'],
    expectedClips: ['Idle', 'Crawl', 'Turn', 'Alert', 'Territorial', 'Recovery'],
    defaultIdleClip: 'Idle',
    clipFallbacks: {
      Idle: ['Recovery', 'Crawl'],
      Crawl: ['Idle'],
      Turn: ['Crawl', 'Idle'],
      Alert: ['Territorial', 'Idle'],
      Territorial: ['Alert', 'Idle'],
      Recovery: ['Idle'],
    },
    minBoundsHeight: 0.35,
    maxBoundsHeight: 1.6,
    minBoundsSpan: 0.6,
    maxBoundsSpan: 2.5,
    useContactShadow: true,
    contactShadowRadius: 0.72,
    emissiveMaterialNames: ['CrawlerDorsalSpine', 'CrawlerEyeGlow'],
    defaultFadeSeconds: 0.18,
  },
  [SpeciesId.ECHO_STALKER]: {
    speciesId: SpeciesId.ECHO_STALKER,
    assetId: 'creature_echo_stalker',
    url: '/assets/creatures/creature_echo_stalker.glb',
    estimatedMemoryBytes: 284_072,
    locomotion: LocomotionType.GROUND,
    requiredBones: ['Root', 'Pelvis', 'Spine', 'Head', 'AcousticCrest', 'Leg_FL', 'Leg_FR'],
    expectedClips: ['Idle', 'CautiousMove', 'SoundReaction', 'Alert', 'Retreat'],
    defaultIdleClip: 'Idle',
    clipFallbacks: {
      Idle: ['CautiousMove'],
      CautiousMove: ['Idle'],
      SoundReaction: ['Alert', 'Idle'],
      Alert: ['SoundReaction', 'Idle'],
      Retreat: ['CautiousMove', 'Idle'],
    },
    minBoundsHeight: 0.5,
    maxBoundsHeight: 2.0,
    minBoundsSpan: 0.5,
    maxBoundsSpan: 3.2,
    useContactShadow: true,
    contactShadowRadius: 0.76,
    emissiveMaterialNames: ['StalkerCrestViolet', 'StalkerBioVein'],
    defaultFadeSeconds: 0.16,
  },
  [SpeciesId.CRYSTAL_GUARDIAN]: {
    speciesId: SpeciesId.CRYSTAL_GUARDIAN,
    assetId: 'creature_crystal_guardian',
    url: '/assets/creatures/creature_crystal_guardian.glb',
    estimatedMemoryBytes: 184_292,
    locomotion: LocomotionType.GROUND,
    requiredBones: ['Root', 'Pelvis', 'Torso', 'Head', 'SpireCluster_C', 'Arm_L', 'Arm_R'],
    expectedClips: [
      'Dormant',
      'Awakening',
      'Idle',
      'GuardMove',
      'DefensiveReaction',
      'ReturnDormant',
    ],
    defaultIdleClip: 'Idle',
    clipFallbacks: {
      Dormant: ['Idle'],
      Awakening: ['Idle', 'DefensiveReaction'],
      Idle: ['Dormant'],
      GuardMove: ['Idle'],
      DefensiveReaction: ['Idle', 'Awakening'],
      ReturnDormant: ['Dormant', 'Idle'],
    },
    minBoundsHeight: 1.2,
    maxBoundsHeight: 3.8,
    minBoundsSpan: 1.0,
    maxBoundsSpan: 3.5,
    useContactShadow: true,
    contactShadowRadius: 1.15,
    emissiveMaterialNames: ['GuardianAmberCrystal', 'GuardianEnergyCore'],
    defaultFadeSeconds: 0.28,
  },
  [SpeciesId.AETHER_DRIFTER]: {
    speciesId: SpeciesId.AETHER_DRIFTER,
    assetId: 'creature_aether_drifter',
    url: '/assets/creatures/creature_aether_drifter.glb',
    estimatedMemoryBytes: 199_056,
    locomotion: LocomotionType.FLOATING,
    requiredBones: ['Root', 'BellCore', 'BellRim', 'MantleSkirt', 'Tentacle_1'],
    expectedClips: ['FloatingIdle', 'Glide', 'GentleTurn', 'LightPulse'],
    defaultIdleClip: 'FloatingIdle',
    clipFallbacks: {
      FloatingIdle: ['Glide'],
      Glide: ['FloatingIdle'],
      GentleTurn: ['Glide', 'FloatingIdle'],
      LightPulse: ['FloatingIdle', 'Glide'],
    },
    minBoundsHeight: 0.8,
    maxBoundsHeight: 3.2,
    minBoundsSpan: 0.6,
    maxBoundsSpan: 2.6,
    useContactShadow: false,
    contactShadowRadius: 0.6,
    emissiveMaterialNames: ['DrifterHarmonicCore', 'DrifterMembrane', 'DrifterFilament'],
    defaultFadeSeconds: 0.32,
  },
  [SpeciesId.BURROWER]: {
    speciesId: SpeciesId.BURROWER,
    assetId: 'creature_burrower',
    url: '/assets/creatures/creature_burrower.glb',
    estimatedMemoryBytes: 179_532,
    locomotion: LocomotionType.SUBTERRANEAN,
    requiredBones: ['Root', 'Torso', 'Head', 'Forelimb_L', 'Forelimb_R', 'Claw_L', 'Claw_R'],
    expectedClips: ['Idle', 'BurrowMove', 'SurfaceEmergence', 'Retreat', 'Alert'],
    defaultIdleClip: 'Idle',
    clipFallbacks: {
      Idle: ['Alert'],
      BurrowMove: ['Retreat', 'Idle'],
      SurfaceEmergence: ['Idle'],
      Retreat: ['BurrowMove', 'Idle'],
      Alert: ['Idle'],
    },
    minBoundsHeight: 0.25,
    maxBoundsHeight: 1.4,
    minBoundsSpan: 0.45,
    maxBoundsSpan: 2.2,
    useContactShadow: true,
    contactShadowRadius: 0.56,
    emissiveMaterialNames: ['BurrowerDiamondClaw', 'BurrowerSensorGlow'],
    defaultFadeSeconds: 0.16,
  },
  [SpeciesId.SKY_RAY]: {
    speciesId: SpeciesId.SKY_RAY,
    assetId: 'creature_sky_ray',
    url: '/assets/creatures/creature_sky_ray.glb',
    estimatedMemoryBytes: 124_176,
    locomotion: LocomotionType.AERIAL,
    requiredBones: ['Root', 'Body', 'WingInner_L', 'WingInner_R', 'TailBase'],
    expectedClips: ['Glide', 'WingMovement', 'Turn', 'Hover', 'GentleDescent'],
    defaultIdleClip: 'Glide',
    clipFallbacks: {
      Glide: ['WingMovement', 'Hover'],
      WingMovement: ['Glide'],
      Turn: ['Glide', 'WingMovement'],
      Hover: ['WingMovement', 'Glide'],
      GentleDescent: ['Glide'],
    },
    minBoundsHeight: 0.1,
    maxBoundsHeight: 1.5,
    minBoundsSpan: 1.8,
    maxBoundsSpan: 6.5,
    useContactShadow: false,
    contactShadowRadius: 1.2,
    emissiveMaterialNames: ['SkyRayBioRidge', 'SkyRayEyeGlow', 'SkyRayWingMembrane'],
    defaultFadeSeconds: 0.30,
  },
  [SpeciesId.THE_ANCIENT]: {
    speciesId: SpeciesId.THE_ANCIENT,
    assetId: 'creature_the_ancient',
    url: '/assets/creatures/creature_the_ancient.glb',
    estimatedMemoryBytes: 412_492,
    locomotion: LocomotionType.FLOATING,
    requiredBones: [
      'Root',
      'Segment1',
      'Head',
      'Segment2',
      'Segment3',
      'TailFluke',
      'PectoralInner_L',
      'PectoralInner_R',
    ],
    expectedClips: ['Dormant', 'SubtleIdle', 'Awakening', 'SlowMovement', 'StoryReaction'],
    defaultIdleClip: 'SubtleIdle',
    clipFallbacks: {
      Dormant: ['SubtleIdle'],
      SubtleIdle: ['SlowMovement', 'Dormant'],
      Awakening: ['StoryReaction', 'SubtleIdle'],
      SlowMovement: ['SubtleIdle'],
      StoryReaction: ['Awakening', 'SubtleIdle'],
    },
    minBoundsHeight: 1.8,
    maxBoundsHeight: 8.5,
    minBoundsSpan: 5.0,
    maxBoundsSpan: 20.0,
    useContactShadow: false,
    contactShadowRadius: 3.5,
    emissiveMaterialNames: ['AncientCorePulse', 'AncientGlacialCrystal'],
    defaultFadeSeconds: 0.45,
  },
};

export function getCreatureVisualSpec(speciesId: SpeciesId): CreatureVisualSpec {
  return CREATURE_VISUAL_SPECS[speciesId];
}

export function listAllCreatureVisualSpecs(): CreatureVisualSpec[] {
  return Object.values(CREATURE_VISUAL_SPECS);
}
