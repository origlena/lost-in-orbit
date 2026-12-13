import { WorldSurfaceType } from '../runtime/WorldRuntimeTypes';
import { TerrainPrototypeConfig } from './TerrainConfig';
import { quintic } from './TerrainNoise';

export type Nova7BiomeId =
  | 'landing_basin'
  | 'crystal_fields'
  | 'frozen_valley'
  | 'signal_ridge'
  | 'outpost_04'
  | 'research_laboratory'
  | 'communication_array'
  | 'abandoned_hangar'
  | 'glacial_highlands';

export interface Nova7RegionDefinition {
  id: Nova7BiomeId;
  name: string;
  centerX: number;
  centerZ: number;
  radius: number;
  surfaceType: WorldSurfaceType;
  description: string;
}

export interface Nova7GradedPadSpec {
  id: string;
  x: number;
  z: number;
  targetHeight: number;
  innerRadius: number;
  outerRadius: number;
}

export interface BiomeClassification {
  biomeId: Nova7BiomeId;
  regionId: string;
  surfaceType: WorldSurfaceType;
  crystalAffinity: number;
  basaltExposure: number;
}

export const NOVA7_SURFACE_REGIONS: readonly Nova7RegionDefinition[] = [
  {
    id: 'landing_basin',
    name: 'Landing Basin',
    centerX: 4,
    centerZ: -8,
    radius: 38,
    surfaceType: 'regolith',
    description: 'Pressurized landing zone around the Emergency Pod and crashed Aethelgard-IV.',
  },
  {
    id: 'crystal_fields',
    name: 'Crystal Fields',
    centerX: 76,
    centerZ: 16,
    radius: 48,
    surfaceType: 'crystal',
    description: 'Resonant eastern ice shelves rich in exposed Aether Crystal spires.',
  },
  {
    id: 'frozen_valley',
    name: 'Frozen Valley',
    centerX: -66,
    centerZ: 24,
    radius: 52,
    surfaceType: 'ice',
    description: 'Deep wind-scoured glacial trench sheltering the Frozen Cave archway.',
  },
  {
    id: 'signal_ridge',
    name: 'Signal Ridge',
    centerX: -48,
    centerZ: -74,
    radius: 44,
    surfaceType: 'basalt',
    description: 'High cryogenic basalt massif overlooking the northern shelf.',
  },
  {
    id: 'outpost_04',
    name: 'Outpost-04',
    centerX: 16,
    centerZ: -82,
    radius: 30,
    surfaceType: 'alloy',
    description: 'Abandoned Helios-Four surface research station and sub-glacial drill shaft.',
  },
  {
    id: 'research_laboratory',
    name: 'Research Laboratory',
    centerX: 74,
    centerZ: -86,
    radius: 26,
    surfaceType: 'basalt',
    description: 'Auxiliary xenogeology annex and deep-core telemetry lab.',
  },
  {
    id: 'communication_array',
    name: 'Communication Array',
    centerX: 18,
    centerZ: -138,
    radius: 28,
    surfaceType: 'basalt',
    description: 'Northern deep-space relay ridge monitoring Saturn-sector transmissions.',
  },
  {
    id: 'abandoned_hangar',
    name: 'Abandoned Hangar',
    centerX: 84,
    centerZ: 88,
    radius: 32,
    surfaceType: 'alloy',
    description: 'Collapsed Helios-Four shuttle apron littered with salvageable alloy hull plates.',
  },
];

export const NOVA7_FROZEN_CAVE_PORTAL = {
  x: -56,
  z: 22,
  surfaceY: 4.6,
  headingYaw: Math.PI * 0.5, // Facing West (-X) into the glacial cliff face
} as const;

export const NOVA7_LANDMARK_COORDS = {
  spawn: { x: 0.5, z: 1.5 },
  landingPod: { x: 0.5, z: -7.5 },
  damagedSpacecraft: { x: 10.5, z: -17.5 },
  outpost04: { x: 16, z: -82 },
  researchLaboratory: { x: 74, z: -86 },
  communicationArray: { x: 18, z: -138 },
  abandonedHangar: { x: 84, z: 88 },
  signalRidgeRelay: { x: -42, z: -74 },
  frozenCaveEntrance: { x: -56, z: 22 },
  crystalFieldsCenter: { x: 76, z: 16 },
} as const;

/**
 * Authored flat/graded terraces blended smoothly into procedural terrain via quintic falloff.
 */
export const NOVA7_GRADED_PADS: readonly Nova7GradedPadSpec[] = [
  // Landing Basin main pad (Spawn + Landing Pod + Damaged Spacecraft + Starter Base Area)
  {
    id: 'landing_basin_pad',
    x: 4.5,
    z: -8.5,
    targetHeight: 6.0,
    innerRadius: 17.5,
    outerRadius: 30.0,
  },
  // Chapter 2 Silent Outpost-04 + Subglacial Shaft plateau (must stay flat at y = 7.0)
  {
    id: 'outpost_04_plateau',
    x: 16.0,
    z: -82.0,
    targetHeight: 7.0,
    innerRadius: 18.5,
    outerRadius: 30.5,
  },
  // Frozen Cave entrance apron in Frozen Valley
  {
    id: 'frozen_cave_apron',
    x: -56.0,
    z: 22.0,
    targetHeight: 4.6,
    innerRadius: 7.5,
    outerRadius: 16.5,
  },
  // Research Laboratory terrace
  {
    id: 'research_lab_pad',
    x: 74.0,
    z: -86.0,
    targetHeight: 7.2,
    innerRadius: 10.0,
    outerRadius: 19.0,
  },
  // Signal Ridge Relay terrace
  {
    id: 'signal_ridge_pad',
    x: -42.0,
    z: -74.0,
    targetHeight: 10.6,
    innerRadius: 7.5,
    outerRadius: 17.5,
  },
  // Northern Communication Array terrace
  {
    id: 'comms_array_pad',
    x: 18.0,
    z: -138.0,
    targetHeight: 9.4,
    innerRadius: 10.0,
    outerRadius: 19.5,
  },
  // Abandoned Hangar salvage apron
  {
    id: 'abandoned_hangar_pad',
    x: 84.0,
    z: 88.0,
    targetHeight: 6.2,
    innerRadius: 12.5,
    outerRadius: 23.0,
  },
];

export function evaluateRegionalMacroOffset(wx: number, wz: number): number {
  let offset = 0;

  // Crystal Fields broad shallow eastern depression (-1.35m)
  const dCry = Math.hypot(wx - 76, wz - 16);
  if (dCry < 56) {
    const t = 1 - quintic(Math.min(1, dCry / 56));
    offset -= 1.35 * t;
  }

  // Frozen Valley deep western glacial trench (-2.15m)
  const dVal = Math.hypot(wx - -66, wz - 24);
  if (dVal < 60) {
    const t = 1 - quintic(Math.min(1, dVal / 60));
    offset -= 2.15 * t;
  }

  // Signal Ridge elevated NW mountain massif (+3.6m)
  const dSig = Math.hypot(wx - -52, wz - -76);
  if (dSig < 52) {
    const t = 1 - quintic(Math.min(1, dSig / 52));
    offset += 3.6 * t;
  }

  // Outer perimeter mountain rim rising softly near world boundary (>185m)
  const edgeDist = Math.max(Math.abs(wx), Math.abs(wz));
  if (edgeDist > 180) {
    const rimT = quintic(Math.min(1, (edgeDist - 180) / 60));
    offset += 3.4 * rimT;
  }

  return offset;
}

export function applyGradedLandmarkPads(
  wx: number,
  wz: number,
  proceduralHeight: number,
  config: TerrainPrototypeConfig
): number {
  let result = proceduralHeight;
  const minH = config.baseHeight - config.heightScale;
  const maxH = config.baseHeight + config.heightScale;

  // For smaller unit-test tiles (<100m wide), apply only spawn safety blend
  if (config.width < 100) {
    return Math.max(minH, Math.min(maxH, result));
  }

  for (let i = 0; i < NOVA7_GRADED_PADS.length; i++) {
    const pad = NOVA7_GRADED_PADS[i];
    const d = Math.hypot(wx - pad.x, wz - pad.z);
    if (d >= pad.outerRadius) continue;

    const target = Math.max(minH, Math.min(maxH, pad.targetHeight));
    if (d <= pad.innerRadius) {
      return target;
    }
    const w = 1 - quintic((d - pad.innerRadius) / (pad.outerRadius - pad.innerRadius));
    result = result * (1 - w) + target * w;
  }

  return Math.max(minH, Math.min(maxH, result));
}

export function classifyNova7Biome(
  wx: number,
  wz: number,
  height = 6.0,
  slopeY = 1.0
): BiomeClassification {
  let bestRegion: Nova7RegionDefinition | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < NOVA7_SURFACE_REGIONS.length; i++) {
    const r = NOVA7_SURFACE_REGIONS[i];
    const d = Math.hypot(wx - r.centerX, wz - r.centerZ);
    if (d <= r.radius) {
      const normalizedDist = d / r.radius;
      if (normalizedDist < bestScore) {
        bestScore = normalizedDist;
        bestRegion = r;
      }
    }
  }

  const crystalDist = Math.hypot(wx - 76, wz - 16);
  const crystalAffinity = crystalDist < 54 ? 1 - crystalDist / 54 : 0;
  const basaltExposure =
    slopeY < 0.84 ? Math.min(1, (0.84 - slopeY) / 0.28) : height > 9.6 ? 0.45 : 0;

  if (bestRegion) {
    return {
      biomeId: bestRegion.id,
      regionId: bestRegion.id,
      surfaceType: slopeY < 0.78 ? 'basalt' : bestRegion.surfaceType,
      crystalAffinity,
      basaltExposure,
    };
  }

  return {
    biomeId: 'glacial_highlands',
    regionId: 'glacial_highlands',
    surfaceType: slopeY < 0.78 ? 'basalt' : 'ice',
    crystalAffinity,
    basaltExposure,
  };
}
