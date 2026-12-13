/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { AssetQualityProfile } from '../../assets/AssetQualityProfile';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import {
  classifyNova7Biome,
  Nova7BiomeId,
} from '../terrain/TerrainBiomeSystem';
import { TerrainSurfaceQueryResult } from '../terrain/TerrainGenerator';
import {
  getChunkBounds,
  getTerrainChunkKey,
} from '../terrain/chunks/TerrainChunkConfig';
import {
  TerrainChunkConfig,
  TerrainChunkCoord,
} from '../terrain/chunks/TerrainChunkTypes';
import {
  EnvironmentAssetSpec,
  getEnvironmentAssetSpec,
  getEnvironmentQualityBudget,
} from './EnvironmentAssetConfig';
import {
  EnvironmentExclusionZone,
  EnvironmentNavigationCorridor,
  getEnvironmentBiomeProfile,
  isPointInExclusionZone,
  isPointInNavigationCorridor,
  NOVA7_ENVIRONMENT_EXCLUSION_ZONES,
  NOVA7_NAVIGATION_CORRIDORS,
} from './EnvironmentBiomeConfig';

export interface EnvironmentPlacementRecord {
  id: string;
  chunkKey: string;
  assetId: string;
  biomeId: Nova7BiomeId;
  position: Vec3;
  /** Quaternion [x, y, z, w] combining deterministic yaw and clamped slope tilt. */
  quaternion: readonly [number, number, number, number];
  scale: number;
  /** Subtle tint applied to natural formations (0xffffff for structures/props). */
  tintHex: number;
  /** Surface normal Y at placement point (for tests and diagnostics). */
  slopeY: number;
  /** Horizontal clearance radius used during placement. */
  clearanceRadius: number;
  /** Deterministic priority rank for monotonic quality thinning. */
  densityPriority: number;
  /** Optional collision box only emitted when asset collision.mode === 'box'. */
  collider: StaticBoxCollider | null;
}

export interface ChunkPlacementOptions {
  worldSeed: number;
  chunkCoord: TerrainChunkCoord;
  chunkConfig: TerrainChunkConfig;
  qualityProfile: AssetQualityProfile;
  sampleSurface: (wx: number, wz: number) => TerrainSurfaceQueryResult;
  /** Override exclusion zones (defaults to NOVA-7 landmarks). */
  exclusionZones?: readonly EnvironmentExclusionZone[];
  /** Override navigation corridors (defaults to NOVA-7 primary routes). */
  navigationCorridors?: readonly EnvironmentNavigationCorridor[];
  /** Force a single biome (useful in focused unit tests). */
  forceBiomeId?: Nova7BiomeId;
}

/**
 * Fast, deterministic 32-bit seeded PRNG (Mulberry32) hashed from world seed + chunk coords.
 */
export function hashChunkSeed(worldSeed: number, cx: number, cz: number): number {
  let h = (Math.imul(Math.trunc(worldSeed), 0x9e3779b1) ^ 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (Math.trunc(cx) + 0x27d4eb2d), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (Math.trunc(cz) + 0x165667b1), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _surfaceNormal = new THREE.Vector3();
const _tiltQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _finalQuat = new THREE.Quaternion();

function computeAlignedQuaternion(
  yawRadians: number,
  normal: Vec3,
  slopeAlignmentFactor: number
): [number, number, number, number] {
  _yawQuat.setFromAxisAngle(_upAxis, yawRadians);
  if (slopeAlignmentFactor <= 0.001) {
    return [_yawQuat.x, _yawQuat.y, _yawQuat.z, _yawQuat.w];
  }
  const len = Math.hypot(normal.x, normal.y, normal.z);
  if (len < 1e-4) {
    return [_yawQuat.x, _yawQuat.y, _yawQuat.z, _yawQuat.w];
  }
  _surfaceNormal.set(normal.x / len, normal.y / len, normal.z / len);
  _tiltQuat.setFromUnitVectors(_upAxis, _surfaceNormal);
  // Slerp from identity toward full surface alignment by clamped slopeAlignmentFactor
  _finalQuat.identity().slerp(_tiltQuat, Math.max(0, Math.min(1, slopeAlignmentFactor)));
  _finalQuat.multiply(_yawQuat);
  return [_finalQuat.x, _finalQuat.y, _finalQuat.z, _finalQuat.w];
}

function buildOptionalCollider(
  spec: EnvironmentAssetSpec,
  pos: Vec3,
  scale: number
): StaticBoxCollider | null {
  if (spec.collision.mode !== 'box') return null;
  const mult = spec.collision.halfExtentScale ?? [0.45, 0.5, 0.45];
  const halfX = spec.expectedBounds.width * mult[0] * scale;
  const halfZ = spec.expectedBounds.depth * mult[2] * scale;
  const height = spec.expectedBounds.height * (mult[1] * 2) * scale;
  return {
    minX: pos.x - halfX,
    minY: pos.y - 0.15,
    minZ: pos.z - halfZ,
    maxX: pos.x + halfX,
    maxY: pos.y + height,
    maxZ: pos.z + halfZ,
  };
}

/**
 * Generates deterministic, chunk-local, biome-aware, slope-restricted, and
 * collision-spaced environment placements for a single terrain chunk `(cx, cz)`.
 *
 * Monotonic quality thinning: candidate slots are always evaluated at full
 * QUALITY determinism first, then filtered cleanly by the active `qualityProfile`
 * so switching quality profiles never shuffles remaining formations.
 */
export function generateEnvironmentChunkPlacements(
  options: ChunkPlacementOptions
): EnvironmentPlacementRecord[] {
  const {
    worldSeed,
    chunkCoord,
    chunkConfig,
    qualityProfile,
    sampleSurface,
    exclusionZones = NOVA7_ENVIRONMENT_EXCLUSION_ZONES,
    navigationCorridors = NOVA7_NAVIGATION_CORRIDORS,
    forceBiomeId,
  } = options;

  const chunkKey = getTerrainChunkKey(chunkCoord.cx, chunkCoord.cz);
  const bounds = getChunkBounds(chunkCoord, chunkConfig);
  const rng = createSeededRng(hashChunkSeed(worldSeed, chunkCoord.cx, chunkCoord.cz));

  // Adapt grid cells to chunk dimensions (default NOVA-7 chunk is 160x160m -> 10x10 = 100 cells)
  const cellsX = Math.max(3, Math.min(10, Math.round(chunkConfig.chunkWidth / 16)));
  const cellsZ = Math.max(3, Math.min(10, Math.round(chunkConfig.chunkDepth / 16)));
  const cellW = chunkConfig.chunkWidth / cellsX;
  const cellD = chunkConfig.chunkDepth / cellsZ;
  const edgeMargin = Math.min(4.5, Math.min(cellW, cellD) * 0.25);

  const perAssetCounts = new Map<string, number>();
  const acceptedAll: Array<{
    record: EnvironmentPlacementRecord;
    densityRoll: number;
  }> = [];

  for (let iz = 0; iz < cellsZ; iz++) {
    for (let ix = 0; ix < cellsX; ix++) {
      // Deterministic jitter inside cell
      const jx = 0.15 + rng() * 0.7;
      const jz = 0.15 + rng() * 0.7;
      const wx = bounds.minX + (ix + jx) * cellW;
      const wz = bounds.minZ + (iz + jz) * cellD;
      const densityRoll = rng();
      const assetPickRoll = rng();
      const yawRoll = rng();
      const scaleRoll = rng();
      const tintRoll = rng();

      // Keep clear of exact chunk seam edges so placements stay cleanly owned by one chunk
      if (
        wx < bounds.minX + edgeMargin ||
        wx > bounds.maxX - edgeMargin ||
        wz < bounds.minZ + edgeMargin ||
        wz > bounds.maxZ - edgeMargin
      ) {
        continue;
      }

      const surface = sampleSurface(wx, wz);
      if (!surface.inBounds || surface.height === null || !Number.isFinite(surface.height)) {
        continue;
      }

      const biomeId: Nova7BiomeId =
        forceBiomeId ??
        classifyNova7Biome(wx, wz, surface.height, surface.slopeY).biomeId;
      const biomeProfile = getEnvironmentBiomeProfile(biomeId);

      // Baseline biome density gate (normalized for QUALITY = 1.0)
      const baseAcceptProb = Math.min(0.95, 0.78 * biomeProfile.densityScale);
      if (densityRoll > baseAcceptProb) {
        continue;
      }

      // Weighted deterministic asset pick respecting per-chunk caps
      let totalWeight = 0;
      const eligible: Array<{ assetId: string; weight: number }> = [];
      for (let i = 0; i < biomeProfile.assets.length; i++) {
        const entry = biomeProfile.assets[i];
        const currentCount = perAssetCounts.get(entry.assetId) ?? 0;
        if (entry.maxPerChunk !== undefined && currentCount >= entry.maxPerChunk) {
          continue;
        }
        const spec = getEnvironmentAssetSpec(entry.assetId);
        if (!spec) continue;
        // Pre-filter by slope and height so steep cliffs still pick cliff/rock assets naturally
        if (
          surface.slopeY < spec.placement.minSlopeY ||
          surface.slopeY > spec.placement.maxSlopeY ||
          surface.height < spec.placement.minHeight ||
          surface.height > spec.placement.maxHeight
        ) {
          continue;
        }
        eligible.push(entry);
        totalWeight += entry.weight;
      }

      if (totalWeight <= 0 || eligible.length === 0) {
        continue;
      }

      let cursor = assetPickRoll * totalWeight;
      let chosenId = eligible[eligible.length - 1].assetId;
      for (let i = 0; i < eligible.length; i++) {
        cursor -= eligible[i].weight;
        if (cursor <= 0) {
          chosenId = eligible[i].assetId;
          break;
        }
      }

      const spec = getEnvironmentAssetSpec(chosenId);
      if (!spec) continue;

      const scale =
        spec.placement.scaleRange[0] +
        scaleRoll * (spec.placement.scaleRange[1] - spec.placement.scaleRange[0]);
      const clearance = spec.placement.clearanceRadius * scale;

      // Landmark exclusion zones & essential navigation corridors
      if (isPointInExclusionZone(wx, wz, clearance * 0.55, exclusionZones)) {
        continue;
      }
      if (
        isPointInNavigationCorridor(wx, wz, clearance * 0.45, navigationCorridors)
      ) {
        continue;
      }

      // Collision-aware spacing against already accepted placements in this chunk
      let overlaps = false;
      for (let i = 0; i < acceptedAll.length; i++) {
        const other = acceptedAll[i].record;
        const minSep = clearance + other.clearanceRadius;
        const dx = wx - other.position.x;
        const dz = wz - other.position.z;
        if (dx * dx + dz * dz < minSep * minSep) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const groundedY = surface.height - spec.placement.groundSinkMeters * scale;
      const position: Vec3 = { x: wx, y: groundedY, z: wz };
      const yaw = yawRoll * Math.PI * 2;
      const quaternion = computeAlignedQuaternion(
        yaw,
        surface.normal,
        spec.placement.slopeAlignmentFactor
      );

      // Subtle tint variation for natural & crystal formations; neutral white for painted sci-fi props
      let tintHex = 0xffffff;
      if (
        (spec.category === 'natural_formation' ||
          spec.category === 'crystal_formation') &&
        biomeProfile.naturalTintHex.length > 0
      ) {
        const tintIdx = Math.floor(tintRoll * biomeProfile.naturalTintHex.length);
        tintHex =
          biomeProfile.naturalTintHex[
            Math.min(biomeProfile.naturalTintHex.length - 1, tintIdx)
          ];
      }

      const record: EnvironmentPlacementRecord = {
        id: `env_${chunkKey}_${ix}_${iz}_${spec.id}`,
        chunkKey,
        assetId: spec.id,
        biomeId,
        position,
        quaternion,
        scale,
        tintHex,
        slopeY: surface.slopeY,
        clearanceRadius: clearance,
        densityPriority: spec.densityPriority,
        collider: buildOptionalCollider(spec, position, scale),
      };

      acceptedAll.push({ record, densityRoll });
      perAssetCounts.set(spec.id, (perAssetCounts.get(spec.id) ?? 0) + 1);
    }
  }

  // Monotonic quality-profile filtering & budget capping
  const budget = getEnvironmentQualityBudget(qualityProfile);
  const filtered: EnvironmentPlacementRecord[] = [];
  const visibleEligible = acceptedAll.filter(({ record }) => {
    const spec = getEnvironmentAssetSpec(record.assetId);
    return spec ? spec.visibleInQuality.includes(qualityProfile) : false;
  });

  // Sort deterministically by (densityPriority asc, densityRoll asc) so MOBILE
  // always retains focal landmarks/boulders/crystals while thinning minor scatter
  visibleEligible.sort((a, b) => {
    if (a.record.densityPriority !== b.record.densityPriority) {
      return a.record.densityPriority - b.record.densityPriority;
    }
    return a.densityRoll - b.densityRoll;
  });

  const targetCount = Math.min(
    budget.maxInstancesPerChunk,
    Math.ceil(visibleEligible.length * budget.densityMultiplier)
  );

  for (let i = 0; i < targetCount && i < visibleEligible.length; i++) {
    filtered.push(visibleEligible[i].record);
  }

  return filtered;
}
