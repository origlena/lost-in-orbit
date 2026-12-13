/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  NOVA7_GRADED_PADS,
  NOVA7_LANDMARK_COORDS,
  Nova7BiomeId,
} from '../terrain/TerrainBiomeSystem';

export interface BiomeAssetWeight {
  assetId: string;
  weight: number;
  /** Optional hard cap per chunk for rare structures/monoliths. */
  maxPerChunk?: number;
}

export interface EnvironmentBiomeProfile {
  biomeId: Nova7BiomeId;
  displayName: string;
  /** Relative density factor (1.0 = baseline, lower in open basin, richer in crystal fields). */
  densityScale: number;
  /** Slight RGB tint shift range applied to natural instanced formations for variation. */
  naturalTintHex: readonly number[];
  /** Weighted asset selection table for this biome. */
  assets: readonly BiomeAssetWeight[];
}

export interface EnvironmentExclusionZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  reason: string;
}

export interface EnvironmentNavigationCorridor {
  id: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
}

/**
 * Habitat-aware NOVA-7 environment composition profiles mapped directly to
 * `TerrainBiomeSystem` regions.
 */
export const ENVIRONMENT_BIOME_PROFILES: Readonly<
  Record<Nova7BiomeId, Readonly<EnvironmentBiomeProfile>>
> = {
  landing_basin: {
    biomeId: 'landing_basin',
    displayName: 'Equatorial Landing Basin',
    densityScale: 0.78,
    naturalTintHex: [0xf1f5f9, 0xe2e8f0, 0xdbeafe, 0xcbd5e1],
    assets: [
      { assetId: 'env_weathered_rock_medium', weight: 28 },
      { assetId: 'env_rock_cluster_small', weight: 30 },
      { assetId: 'env_ice_boulder_large', weight: 14 },
      { assetId: 'env_crystal_cluster_small', weight: 8, maxPerChunk: 5 },
      { assetId: 'env_research_container', weight: 10, maxPerChunk: 3 },
      { assetId: 'env_comm_antenna_wreckage', weight: 8, maxPerChunk: 2 },
      { assetId: 'env_utility_module_small', weight: 3, maxPerChunk: 1 },
    ],
  },
  crystal_fields: {
    biomeId: 'crystal_fields',
    displayName: 'Crystal Fields',
    densityScale: 1.15,
    naturalTintHex: [0xe0f2fe, 0xbae6fd, 0xdbeafe, 0xcffafe],
    assets: [
      { assetId: 'env_crystal_cluster_small', weight: 28 },
      { assetId: 'env_crystal_formation_medium', weight: 22, maxPerChunk: 10 },
      { assetId: 'env_crystal_structure_large', weight: 10, maxPerChunk: 4 },
      { assetId: 'env_ice_pillar_jagged', weight: 18, maxPerChunk: 9 },
      { assetId: 'env_ice_boulder_large', weight: 10 },
      { assetId: 'env_rock_cluster_small', weight: 10 },
      { assetId: 'env_research_container', weight: 2, maxPerChunk: 1 },
    ],
  },
  frozen_valley: {
    biomeId: 'frozen_valley',
    displayName: 'Frozen Valley',
    densityScale: 1.0,
    naturalTintHex: [0xe2e8f0, 0xcbd5e1, 0xdbeafe, 0xbfe3f8],
    assets: [
      { assetId: 'env_ice_boulder_large', weight: 26 },
      { assetId: 'env_frost_cliff_formation', weight: 16, maxPerChunk: 6 },
      { assetId: 'env_ice_pillar_jagged', weight: 18, maxPerChunk: 8 },
      { assetId: 'env_weathered_rock_medium', weight: 18 },
      { assetId: 'env_rock_cluster_small', weight: 14 },
      { assetId: 'env_research_container', weight: 5, maxPerChunk: 2 },
      { assetId: 'env_comm_antenna_wreckage', weight: 3, maxPerChunk: 1 },
    ],
  },
  signal_ridge: {
    biomeId: 'signal_ridge',
    displayName: 'Signal Ridge',
    densityScale: 0.96,
    naturalTintHex: [0xd4dce8, 0xcbd5e1, 0xbfcfe0, 0xe2e8f0],
    assets: [
      { assetId: 'env_weathered_rock_medium', weight: 26 },
      { assetId: 'env_frost_cliff_formation', weight: 16, maxPerChunk: 6 },
      { assetId: 'env_rock_cluster_small', weight: 18 },
      { assetId: 'env_comm_antenna_wreckage', weight: 16, maxPerChunk: 4 },
      { assetId: 'env_research_container', weight: 12, maxPerChunk: 3 },
      { assetId: 'env_utility_module_small', weight: 8, maxPerChunk: 2 },
      { assetId: 'env_outpost_module_segment', weight: 9, maxPerChunk: 1 },
    ],
  },
  outpost_04: {
    biomeId: 'outpost_04',
    displayName: 'Outpost-04 Perimeter',
    densityScale: 0.72,
    naturalTintHex: [0xe2e8f0, 0xcbd5e1, 0xdbeafe],
    assets: [
      { assetId: 'env_research_container', weight: 22, maxPerChunk: 3 },
      { assetId: 'env_utility_module_small', weight: 16, maxPerChunk: 2 },
      { assetId: 'env_outpost_module_segment', weight: 14, maxPerChunk: 1 },
      { assetId: 'env_comm_antenna_wreckage', weight: 12, maxPerChunk: 2 },
      { assetId: 'env_weathered_rock_medium', weight: 20 },
      { assetId: 'env_rock_cluster_small', weight: 20 },
    ],
  },
  research_laboratory: {
    biomeId: 'research_laboratory',
    displayName: 'Research Laboratory Annex',
    densityScale: 0.85,
    naturalTintHex: [0xe2e8f0, 0xdbeafe, 0xcbd5e1],
    assets: [
      { assetId: 'env_research_container', weight: 22, maxPerChunk: 3 },
      { assetId: 'env_utility_module_small', weight: 16, maxPerChunk: 2 },
      { assetId: 'env_outpost_module_segment', weight: 12, maxPerChunk: 1 },
      { assetId: 'env_crystal_cluster_small', weight: 14 },
      { assetId: 'env_weathered_rock_medium', weight: 20 },
      { assetId: 'env_rock_cluster_small', weight: 16 },
    ],
  },
  communication_array: {
    biomeId: 'communication_array',
    displayName: 'Communication Array Ridge',
    densityScale: 0.88,
    naturalTintHex: [0xd4dce8, 0xcbd5e1, 0xe2e8f0],
    assets: [
      { assetId: 'env_comm_antenna_wreckage', weight: 24, maxPerChunk: 4 },
      { assetId: 'env_utility_module_small', weight: 14, maxPerChunk: 2 },
      { assetId: 'env_research_container', weight: 12, maxPerChunk: 2 },
      { assetId: 'env_weathered_rock_medium', weight: 24 },
      { assetId: 'env_frost_cliff_formation', weight: 12, maxPerChunk: 4 },
      { assetId: 'env_rock_cluster_small', weight: 14 },
    ],
  },
  abandoned_hangar: {
    biomeId: 'abandoned_hangar',
    displayName: 'Abandoned Hangar Salvage Apron',
    densityScale: 0.86,
    naturalTintHex: [0xe2e8f0, 0xcbd5e1, 0xdce6f2],
    assets: [
      { assetId: 'env_comm_antenna_wreckage', weight: 22, maxPerChunk: 4 },
      { assetId: 'env_research_container', weight: 20, maxPerChunk: 4 },
      { assetId: 'env_outpost_module_segment', weight: 10, maxPerChunk: 1 },
      { assetId: 'env_utility_module_small', weight: 12, maxPerChunk: 2 },
      { assetId: 'env_weathered_rock_medium', weight: 18 },
      { assetId: 'env_rock_cluster_small', weight: 18 },
    ],
  },
  glacial_highlands: {
    biomeId: 'glacial_highlands',
    displayName: 'Glacial Highlands',
    densityScale: 0.9,
    naturalTintHex: [0xe2e8f0, 0xdbeafe, 0xcbd5e1, 0xbfd8f5],
    assets: [
      { assetId: 'env_ice_boulder_large', weight: 24 },
      { assetId: 'env_weathered_rock_medium', weight: 24 },
      { assetId: 'env_rock_cluster_small', weight: 20 },
      { assetId: 'env_ice_pillar_jagged', weight: 14, maxPerChunk: 7 },
      { assetId: 'env_frost_cliff_formation', weight: 10, maxPerChunk: 5 },
      { assetId: 'env_crystal_cluster_small', weight: 5, maxPerChunk: 4 },
      { assetId: 'env_research_container', weight: 2, maxPerChunk: 1 },
      { assetId: 'env_comm_antenna_wreckage', weight: 1, maxPerChunk: 1 },
    ],
  },
};

export function getEnvironmentBiomeProfile(
  biomeId: Nova7BiomeId
): Readonly<EnvironmentBiomeProfile> {
  return (
    ENVIRONMENT_BIOME_PROFILES[biomeId] ??
    ENVIRONMENT_BIOME_PROFILES.glacial_highlands
  );
}

/**
 * Protected landmark exclusion discs preserving existing spawn safety, landing pod,
 * Aethelgard-IV spacecraft, Outpost-04 plateau, Frozen Cave portal, outer facilities,
 * and hardcoded TerrainPrototypeScene survey beacon & spire spots.
 */
export const NOVA7_ENVIRONMENT_EXCLUSION_ZONES: readonly EnvironmentExclusionZone[] = [
  // Graded landing/facility pads (tight inner clearings so surroundings still feel rich)
  ...NOVA7_GRADED_PADS.map((pad) => ({
    id: `pad_${pad.id}`,
    x: pad.x,
    z: pad.z,
    radius: pad.id === 'landing_basin_pad' ? 19.5 : pad.innerRadius + 3.0,
    reason: `Preserve graded landmark pad '${pad.id}'`,
  })),
  // Explicit hero landmarks
  {
    id: 'spawn_clearing',
    x: NOVA7_LANDMARK_COORDS.spawn.x,
    z: NOVA7_LANDMARK_COORDS.spawn.z,
    radius: 12.0,
    reason: 'Keep player initial spawn unobstructed',
  },
  {
    id: 'landing_pod_pad',
    x: NOVA7_LANDMARK_COORDS.landingPod.x,
    z: NOVA7_LANDMARK_COORDS.landingPod.z,
    radius: 9.5,
    reason: 'Keep Emergency Landing Pod console & perimeter accessible',
  },
  {
    id: 'damaged_spacecraft_pad',
    x: NOVA7_LANDMARK_COORDS.damagedSpacecraft.x,
    z: NOVA7_LANDMARK_COORDS.damagedSpacecraft.z,
    radius: 14.0,
    reason: 'Keep Aethelgard-IV repair zones unobstructed',
  },
  {
    id: 'frozen_cave_portal',
    x: NOVA7_LANDMARK_COORDS.frozenCaveEntrance.x,
    z: NOVA7_LANDMARK_COORDS.frozenCaveEntrance.z,
    radius: 11.5,
    reason: 'Keep Frozen Cave archway unobstructed',
  },
  {
    id: 'outpost_04_shaft',
    x: NOVA7_LANDMARK_COORDS.outpost04.x,
    z: NOVA7_LANDMARK_COORDS.outpost04.z,
    radius: 22.0,
    reason: 'Keep Silent Outpost-04 and subglacial drill shaft unobstructed',
  },
];

/**
 * Essential primary navigation corridors kept clear of blocking structures and heavy clusters.
 */
export const NOVA7_NAVIGATION_CORRIDORS: readonly EnvironmentNavigationCorridor[] = [
  {
    id: 'corridor_pod_to_ship',
    ax: NOVA7_LANDMARK_COORDS.landingPod.x,
    az: NOVA7_LANDMARK_COORDS.landingPod.z,
    bx: NOVA7_LANDMARK_COORDS.damagedSpacecraft.x,
    bz: NOVA7_LANDMARK_COORDS.damagedSpacecraft.z,
    halfWidth: 5.5,
  },
  {
    id: 'corridor_ship_to_outpost',
    ax: NOVA7_LANDMARK_COORDS.damagedSpacecraft.x,
    az: NOVA7_LANDMARK_COORDS.damagedSpacecraft.z,
    bx: NOVA7_LANDMARK_COORDS.outpost04.x,
    bz: NOVA7_LANDMARK_COORDS.outpost04.z,
    halfWidth: 5.5,
  },
  {
    id: 'corridor_pod_to_frozen_cave',
    ax: NOVA7_LANDMARK_COORDS.landingPod.x,
    az: NOVA7_LANDMARK_COORDS.landingPod.z,
    bx: NOVA7_LANDMARK_COORDS.frozenCaveEntrance.x,
    bz: NOVA7_LANDMARK_COORDS.frozenCaveEntrance.z,
    halfWidth: 5.0,
  },
  {
    id: 'corridor_pod_to_crystal_fields',
    ax: NOVA7_LANDMARK_COORDS.landingPod.x,
    az: NOVA7_LANDMARK_COORDS.landingPod.z,
    bx: NOVA7_LANDMARK_COORDS.crystalFieldsCenter.x,
    bz: NOVA7_LANDMARK_COORDS.crystalFieldsCenter.z,
    halfWidth: 5.0,
  },
  {
    id: 'corridor_outpost_to_signal_ridge',
    ax: NOVA7_LANDMARK_COORDS.outpost04.x,
    az: NOVA7_LANDMARK_COORDS.outpost04.z,
    bx: NOVA7_LANDMARK_COORDS.signalRidgeRelay.x,
    bz: NOVA7_LANDMARK_COORDS.signalRidgeRelay.z,
    halfWidth: 5.0,
  },
];

export function distancePointToSegmentXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) {
    return Math.hypot(px - ax, pz - az);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  return Math.hypot(px - cx, pz - cz);
}

export function isPointInExclusionZone(
  wx: number,
  wz: number,
  extraMargin = 0,
  zones: readonly EnvironmentExclusionZone[] = NOVA7_ENVIRONMENT_EXCLUSION_ZONES
): boolean {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const r = z.radius + extraMargin;
    const dx = wx - z.x;
    const dz = wz - z.z;
    if (dx * dx + dz * dz <= r * r) {
      return true;
    }
  }
  return false;
}

export function isPointInNavigationCorridor(
  wx: number,
  wz: number,
  extraMargin = 0,
  corridors: readonly EnvironmentNavigationCorridor[] = NOVA7_NAVIGATION_CORRIDORS
): boolean {
  for (let i = 0; i < corridors.length; i++) {
    const c = corridors[i];
    const dist = distancePointToSegmentXZ(wx, wz, c.ax, c.az, c.bx, c.bz);
    if (dist <= c.halfWidth + extraMargin) {
      return true;
    }
  }
  return false;
}
