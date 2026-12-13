/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AssetQualityProfile } from '../../assets/AssetQualityProfile';

export type EnvironmentAssetCategory =
  | 'natural_formation'
  | 'crystal_formation'
  | 'environmental_prop'
  | 'scifi_structure';

export type EnvironmentMaterialProfileId =
  | 'glacial_ice'
  | 'weathered_basalt'
  | 'luminous_crystal'
  | 'frosted_industrial'
  | 'outpost_hull';

export type EnvironmentRenderMode = 'instanced' | 'cloned';

export type EnvironmentAssetSourceType = 'procedural_glb' | 'authored_glb';

export interface EnvironmentExpectedBounds {
  width: number;
  height: number;
  depth: number;
  /** Allowable proportional tolerance for validation (e.g., 0.55 = ±55%). */
  toleranceRatio: number;
}

export interface EnvironmentLodSpec {
  /** Maximum visibility distance (meters) per quality profile. */
  maxDistanceByQuality: Readonly<Record<AssetQualityProfile, number>>;
  /** Maximum distance (meters) at which this asset casts shadows. */
  shadowDistanceByQuality: Readonly<Record<AssetQualityProfile, number>>;
}

export interface EnvironmentPlacementRestrictions {
  /** Minimum surface normal Y (cos(maxSlopeAngle)). 1.0 = flat, 0.707 = 45 deg. */
  minSlopeY: number;
  /** Maximum surface normal Y (allows restricting to steep cliffs if < 1.0). */
  maxSlopeY: number;
  /** Minimum terrain height in meters. */
  minHeight: number;
  /** Maximum terrain height in meters. */
  maxHeight: number;
  /** Minimum horizontal clearance radius (meters) from other placed environment assets. */
  clearanceRadius: number;
  /** Vertical sink into ground (meters) so edges never float on sloped terrain. */
  groundSinkMeters: number;
  /** Fraction [0..1] of surface normal tilt adopted by this asset (0 = strictly vertical). */
  slopeAlignmentFactor: number;
  /** Random uniform scale variation range [min, max]. */
  scaleRange: readonly [number, number];
}

export interface EnvironmentCollisionSpec {
  /** Decorative objects are non-blocking by default ('none'). */
  mode: 'none' | 'box';
  /** Half-extents multiplier relative to asset bounds when mode === 'box'. */
  halfExtentScale?: readonly [number, number, number];
}

export interface EnvironmentEmissiveConfig {
  enabled: boolean;
  /** Maximum allowed emissive intensity cap to prevent excessive glow/bloom. */
  maxEmissiveIntensity: number;
  /** Subtle ambient breathing pulse amplitude (0 = static). */
  pulseAmplitude: number;
}

export interface EnvironmentAssetSpec {
  id: string;
  displayName: string;
  category: EnvironmentAssetCategory;
  glbPath: string;
  source: EnvironmentAssetSourceType;
  renderMode: EnvironmentRenderMode;
  materialProfile: EnvironmentMaterialProfileId;
  expectedBounds: EnvironmentExpectedBounds;
  triangleBudget: number;
  maxMaterials: number;
  maxTextureDimension: number;
  estimatedFileBytes: number;
  hasTranslucentMaterials: boolean;
  lod: EnvironmentLodSpec;
  placement: EnvironmentPlacementRestrictions;
  collision: EnvironmentCollisionSpec;
  visibleInQuality: ReadonlyArray<AssetQualityProfile>;
  castShadow: boolean;
  receiveShadow: boolean;
  emissive: EnvironmentEmissiveConfig;
  /** Deterministic priority rank (lower = kept first when density is reduced on MOBILE). */
  densityPriority: number;
}

/**
 * Representative Stage 2.0C.4.1 collection of 12 NOVA-7 environment GLB assets
 * spanning all 4 target categories:
 * - 5 Natural Formations
 * - 3 Crystal Formations
 * - 2 Environmental Props (abandoned container/equipment + damaged antenna/wreckage)
 * - 2 Sci-Fi Structures (modular research outpost exterior segment + small cryo-utility module)
 *
 * All 12 assets are deterministically generated procedural glTF 2.0 `.glb` files
 * bundled locally under `public/assets/environment/`.
 */
export const NOVA7_ENVIRONMENT_ASSET_SPECS: readonly EnvironmentAssetSpec[] = [
  // =========================================================================
  // A. NATURAL FORMATIONS (5)
  // =========================================================================
  {
    id: 'env_ice_boulder_large',
    displayName: 'Large Glacial Ice Boulder',
    category: 'natural_formation',
    glbPath: '/assets/environment/env_ice_boulder_large.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'glacial_ice',
    expectedBounds: { width: 3.1, height: 2.0, depth: 2.8, toleranceRatio: 0.55 },
    triangleBudget: 1600,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 61_488,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 95, BALANCED: 155, QUALITY: 230 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 75, QUALITY: 130 },
    },
    placement: {
      minSlopeY: 0.72,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 28,
      clearanceRadius: 3.2,
      groundSinkMeters: 0.22,
      slopeAlignmentFactor: 0.45,
      scaleRange: [0.82, 1.24],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: false, maxEmissiveIntensity: 0, pulseAmplitude: 0 },
    densityPriority: 1,
  },
  {
    id: 'env_weathered_rock_medium',
    displayName: 'Medium Weathered Basalt Formation',
    category: 'natural_formation',
    glbPath: '/assets/environment/env_weathered_rock_medium.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'weathered_basalt',
    expectedBounds: { width: 2.1, height: 1.45, depth: 1.9, toleranceRatio: 0.55 },
    triangleBudget: 1400,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 61_532,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 85, BALANCED: 140, QUALITY: 210 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 65, QUALITY: 115 },
    },
    placement: {
      minSlopeY: 0.68,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 30,
      clearanceRadius: 2.3,
      groundSinkMeters: 0.16,
      slopeAlignmentFactor: 0.55,
      scaleRange: [0.8, 1.28],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: false, maxEmissiveIntensity: 0, pulseAmplitude: 0 },
    densityPriority: 2,
  },
  {
    id: 'env_rock_cluster_small',
    displayName: 'Small Scattered Rock Cluster',
    category: 'natural_formation',
    glbPath: '/assets/environment/env_rock_cluster_small.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'weathered_basalt',
    expectedBounds: { width: 1.55, height: 0.55, depth: 1.45, toleranceRatio: 0.6 },
    triangleBudget: 1100,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 57_656,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 55, BALANCED: 95, QUALITY: 150 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 40, QUALITY: 70 },
    },
    placement: {
      minSlopeY: 0.76,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 28,
      clearanceRadius: 1.4,
      groundSinkMeters: 0.08,
      slopeAlignmentFactor: 0.72,
      scaleRange: [0.75, 1.3],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: false,
    receiveShadow: true,
    emissive: { enabled: false, maxEmissiveIntensity: 0, pulseAmplitude: 0 },
    densityPriority: 5,
  },
  {
    id: 'env_ice_pillar_jagged',
    displayName: 'Jagged Glacial Ice Pillar',
    category: 'natural_formation',
    glbPath: '/assets/environment/env_ice_pillar_jagged.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'glacial_ice',
    expectedBounds: { width: 1.7, height: 4.3, depth: 1.6, toleranceRatio: 0.55 },
    triangleBudget: 1500,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 26_752,
    hasTranslucentMaterials: true,
    lod: {
      maxDistanceByQuality: { MOBILE: 110, BALANCED: 175, QUALITY: 250 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 85, QUALITY: 145 },
    },
    placement: {
      minSlopeY: 0.76,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 26,
      clearanceRadius: 2.5,
      groundSinkMeters: 0.24,
      slopeAlignmentFactor: 0.16,
      scaleRange: [0.85, 1.3],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.22, pulseAmplitude: 0 },
    densityPriority: 2,
  },
  {
    id: 'env_frost_cliff_formation',
    displayName: 'Frost-Covered Cliff Formation',
    category: 'natural_formation',
    glbPath: '/assets/environment/env_frost_cliff_formation.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'weathered_basalt',
    expectedBounds: { width: 5.2, height: 3.6, depth: 3.5, toleranceRatio: 0.55 },
    triangleBudget: 2000,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 72_560,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 120, BALANCED: 190, QUALITY: 270 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 95, QUALITY: 160 },
    },
    placement: {
      minSlopeY: 0.62,
      maxSlopeY: 0.995,
      minHeight: 1.5,
      maxHeight: 32,
      clearanceRadius: 4.8,
      groundSinkMeters: 0.42,
      slopeAlignmentFactor: 0.22,
      scaleRange: [0.88, 1.2],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: false, maxEmissiveIntensity: 0, pulseAmplitude: 0 },
    densityPriority: 1,
  },

  // =========================================================================
  // B. CRYSTAL FORMATIONS (3)
  // =========================================================================
  {
    id: 'env_crystal_cluster_small',
    displayName: 'Small Luminous Crystal Cluster',
    category: 'crystal_formation',
    glbPath: '/assets/environment/env_crystal_cluster_small.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'luminous_crystal',
    expectedBounds: { width: 1.15, height: 1.25, depth: 1.1, toleranceRatio: 0.55 },
    triangleBudget: 1200,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 41_156,
    hasTranslucentMaterials: true,
    lod: {
      maxDistanceByQuality: { MOBILE: 65, BALANCED: 115, QUALITY: 175 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 45, QUALITY: 80 },
    },
    placement: {
      minSlopeY: 0.78,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 24,
      clearanceRadius: 1.8,
      groundSinkMeters: 0.1,
      slopeAlignmentFactor: 0.3,
      scaleRange: [0.82, 1.25],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: false,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.72, pulseAmplitude: 0.08 },
    densityPriority: 3,
  },
  {
    id: 'env_crystal_formation_medium',
    displayName: 'Medium Resonant Crystal Formation',
    category: 'crystal_formation',
    glbPath: '/assets/environment/env_crystal_formation_medium.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'luminous_crystal',
    expectedBounds: { width: 2.1, height: 2.65, depth: 1.95, toleranceRatio: 0.55 },
    triangleBudget: 1600,
    maxMaterials: 4,
    maxTextureDimension: 512,
    estimatedFileBytes: 59_880,
    hasTranslucentMaterials: true,
    lod: {
      maxDistanceByQuality: { MOBILE: 95, BALANCED: 155, QUALITY: 230 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 70, QUALITY: 125 },
    },
    placement: {
      minSlopeY: 0.8,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 22,
      clearanceRadius: 2.8,
      groundSinkMeters: 0.16,
      slopeAlignmentFactor: 0.2,
      scaleRange: [0.85, 1.22],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.78, pulseAmplitude: 0.1 },
    densityPriority: 2,
  },
  {
    id: 'env_crystal_structure_large',
    displayName: 'Large Environmental Crystal Monolith',
    category: 'crystal_formation',
    glbPath: '/assets/environment/env_crystal_structure_large.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'luminous_crystal',
    expectedBounds: { width: 3.4, height: 5.1, depth: 3.1, toleranceRatio: 0.55 },
    triangleBudget: 2200,
    maxMaterials: 5,
    maxTextureDimension: 512,
    estimatedFileBytes: 76_992,
    hasTranslucentMaterials: true,
    lod: {
      maxDistanceByQuality: { MOBILE: 120, BALANCED: 195, QUALITY: 280 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 95, QUALITY: 160 },
    },
    placement: {
      minSlopeY: 0.84,
      maxSlopeY: 1.0,
      minHeight: -4,
      maxHeight: 20,
      clearanceRadius: 4.5,
      groundSinkMeters: 0.26,
      slopeAlignmentFactor: 0.1,
      scaleRange: [0.9, 1.16],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.82, pulseAmplitude: 0.12 },
    densityPriority: 1,
  },

  // =========================================================================
  // C. ENVIRONMENTAL PROPS (2)
  // =========================================================================
  {
    id: 'env_research_container',
    displayName: 'Abandoned Scientific Container & Equipment',
    category: 'environmental_prop',
    glbPath: '/assets/environment/env_research_container.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'frosted_industrial',
    expectedBounds: { width: 2.15, height: 1.35, depth: 1.55, toleranceRatio: 0.5 },
    triangleBudget: 1800,
    maxMaterials: 5,
    maxTextureDimension: 512,
    estimatedFileBytes: 83_540,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 75, BALANCED: 130, QUALITY: 195 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 60, QUALITY: 110 },
    },
    placement: {
      minSlopeY: 0.88,
      maxSlopeY: 1.0,
      minHeight: 1,
      maxHeight: 24,
      clearanceRadius: 2.6,
      groundSinkMeters: 0.08,
      slopeAlignmentFactor: 0.65,
      scaleRange: [0.92, 1.08],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.7, pulseAmplitude: 0.06 },
    densityPriority: 3,
  },
  {
    id: 'env_comm_antenna_wreckage',
    displayName: 'Damaged Communication Antenna & Frozen Wreckage',
    category: 'environmental_prop',
    glbPath: '/assets/environment/env_comm_antenna_wreckage.glb',
    source: 'procedural_glb',
    renderMode: 'instanced',
    materialProfile: 'frosted_industrial',
    expectedBounds: { width: 2.35, height: 3.15, depth: 2.1, toleranceRatio: 0.5 },
    triangleBudget: 2000,
    maxMaterials: 5,
    maxTextureDimension: 512,
    estimatedFileBytes: 53_452,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 90, BALANCED: 150, QUALITY: 225 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 70, QUALITY: 125 },
    },
    placement: {
      minSlopeY: 0.84,
      maxSlopeY: 1.0,
      minHeight: 1,
      maxHeight: 28,
      clearanceRadius: 2.9,
      groundSinkMeters: 0.12,
      slopeAlignmentFactor: 0.35,
      scaleRange: [0.9, 1.12],
    },
    collision: { mode: 'none' },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.78, pulseAmplitude: 0.1 },
    densityPriority: 2,
  },

  // =========================================================================
  // D. SCI-FI STRUCTURES (2)
  // =========================================================================
  {
    id: 'env_outpost_module_segment',
    displayName: 'Modular Research Outpost Exterior Segment',
    category: 'scifi_structure',
    glbPath: '/assets/environment/env_outpost_module_segment.glb',
    source: 'procedural_glb',
    renderMode: 'cloned',
    materialProfile: 'outpost_hull',
    expectedBounds: { width: 4.8, height: 3.35, depth: 3.8, toleranceRatio: 0.45 },
    triangleBudget: 2600,
    maxMaterials: 6,
    maxTextureDimension: 512,
    estimatedFileBytes: 133_444,
    hasTranslucentMaterials: true,
    lod: {
      maxDistanceByQuality: { MOBILE: 120, BALANCED: 195, QUALITY: 280 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 95, QUALITY: 165 },
    },
    placement: {
      minSlopeY: 0.91,
      maxSlopeY: 1.0,
      minHeight: 2,
      maxHeight: 24,
      clearanceRadius: 5.5,
      groundSinkMeters: 0.24,
      slopeAlignmentFactor: 0.08,
      scaleRange: [0.96, 1.04],
    },
    collision: { mode: 'box', halfExtentScale: [0.46, 0.5, 0.46] },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.85, pulseAmplitude: 0.05 },
    densityPriority: 1,
  },
  {
    id: 'env_utility_module_small',
    displayName: 'Small Industrial Cryo-Utility Module',
    category: 'scifi_structure',
    glbPath: '/assets/environment/env_utility_module_small.glb',
    source: 'procedural_glb',
    renderMode: 'cloned',
    materialProfile: 'outpost_hull',
    expectedBounds: { width: 2.6, height: 2.2, depth: 2.1, toleranceRatio: 0.45 },
    triangleBudget: 2000,
    maxMaterials: 6,
    maxTextureDimension: 512,
    estimatedFileBytes: 72_100,
    hasTranslucentMaterials: false,
    lod: {
      maxDistanceByQuality: { MOBILE: 95, BALANCED: 160, QUALITY: 235 },
      shadowDistanceByQuality: { MOBILE: 0, BALANCED: 75, QUALITY: 135 },
    },
    placement: {
      minSlopeY: 0.9,
      maxSlopeY: 1.0,
      minHeight: 2,
      maxHeight: 26,
      clearanceRadius: 3.4,
      groundSinkMeters: 0.14,
      slopeAlignmentFactor: 0.15,
      scaleRange: [0.94, 1.06],
    },
    collision: { mode: 'box', halfExtentScale: [0.45, 0.5, 0.45] },
    visibleInQuality: ['MOBILE', 'BALANCED', 'QUALITY'],
    castShadow: true,
    receiveShadow: true,
    emissive: { enabled: true, maxEmissiveIntensity: 0.78, pulseAmplitude: 0.06 },
    densityPriority: 2,
  },
];

export const ENVIRONMENT_ASSET_SPEC_BY_ID: ReadonlyMap<string, EnvironmentAssetSpec> =
  new Map(NOVA7_ENVIRONMENT_ASSET_SPECS.map((spec) => [spec.id, spec]));

export function getEnvironmentAssetSpec(id: string): EnvironmentAssetSpec | null {
  return ENVIRONMENT_ASSET_SPEC_BY_ID.get(id) ?? null;
}

export function listEnvironmentAssetSpecsByCategory(
  category: EnvironmentAssetCategory
): EnvironmentAssetSpec[] {
  return NOVA7_ENVIRONMENT_ASSET_SPECS.filter((s) => s.category === category);
}

export interface EnvironmentQualityBudget {
  profile: AssetQualityProfile;
  /** Fraction [0..1] of deterministic chunk placements kept active. */
  densityMultiplier: number;
  /** Hard cap on rendered instances per chunk. */
  maxInstancesPerChunk: number;
  /** Maximum active chunks populated with environment assets around player. */
  maxActiveEnvChunks: number;
  /** Whether transparent crystal materials are simplified to opaque specular shading. */
  simplifyTransparency: boolean;
  /** Whether procedural detail normal/roughness maps are enabled. */
  enableDetailMaps: boolean;
  /** Procedural detail texture dimension (pixels). */
  detailMapResolution: number;
  /** Maximum shadow-casting environment instances allowed per chunk. */
  allowShadows: boolean;
}

export const ENVIRONMENT_QUALITY_BUDGETS: Readonly<
  Record<AssetQualityProfile, Readonly<EnvironmentQualityBudget>>
> = {
  MOBILE: {
    profile: 'MOBILE',
    densityMultiplier: 0.45,
    maxInstancesPerChunk: 28,
    maxActiveEnvChunks: 5,
    simplifyTransparency: true,
    enableDetailMaps: false,
    detailMapResolution: 64,
    allowShadows: false,
  },
  BALANCED: {
    profile: 'BALANCED',
    densityMultiplier: 0.75,
    maxInstancesPerChunk: 52,
    maxActiveEnvChunks: 9,
    simplifyTransparency: false,
    enableDetailMaps: true,
    detailMapResolution: 128,
    allowShadows: true,
  },
  QUALITY: {
    profile: 'QUALITY',
    densityMultiplier: 1.0,
    maxInstancesPerChunk: 76,
    maxActiveEnvChunks: 13,
    simplifyTransparency: false,
    enableDetailMaps: true,
    detailMapResolution: 256,
    allowShadows: true,
  },
};

export function getEnvironmentQualityBudget(
  profile: AssetQualityProfile
): Readonly<EnvironmentQualityBudget> {
  return ENVIRONMENT_QUALITY_BUDGETS[profile] ?? ENVIRONMENT_QUALITY_BUDGETS.BALANCED;
}
