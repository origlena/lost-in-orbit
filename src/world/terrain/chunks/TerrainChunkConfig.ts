import {
  DEFAULT_TERRAIN_PROTOTYPE_CONFIG,
  normalizeTerrainConfig,
} from '../TerrainConfig';
import {
  TerrainChunkBounds,
  TerrainChunkConfig,
  TerrainChunkConfigInput,
  TerrainChunkCoord,
} from './TerrainChunkTypes';

export const DEFAULT_TERRAIN_CHUNK_CONFIG: Readonly<TerrainChunkConfig> = {
  chunkWidth: DEFAULT_TERRAIN_PROTOTYPE_CONFIG.width,
  chunkDepth: DEFAULT_TERRAIN_PROTOTYPE_CONFIG.depth,
  resolution: DEFAULT_TERRAIN_PROTOTYPE_CONFIG.resolution,
  gridRadius: 1, // 3 x 3 bounded grid: cx, cz in [-1, 0, +1]
  seed: DEFAULT_TERRAIN_PROTOTYPE_CONFIG.seed,
  terrainConfig: { ...DEFAULT_TERRAIN_PROTOTYPE_CONFIG },
};

/**
 * Normalizes chunk and underlying global heightfield configuration.
 * Enforces one consistent chunk-size, resolution, seed, and bounded gridRadius.
 */
export function normalizeTerrainChunkConfig(
  input: TerrainChunkConfigInput = {}
): TerrainChunkConfig {
  const mergedTerrain = normalizeTerrainConfig({
    ...input.terrainConfig,
    ...(input.chunkWidth !== undefined ? { width: input.chunkWidth } : {}),
    ...(input.chunkDepth !== undefined ? { depth: input.chunkDepth } : {}),
    ...(input.resolution !== undefined ? { resolution: input.resolution } : {}),
    ...(input.seed !== undefined ? { seed: input.seed } : {}),
  });

  const gridRadius = Math.max(
    0,
    Math.min(
      3,
      Math.floor(
        Number.isFinite(input.gridRadius)
          ? (input.gridRadius as number)
          : DEFAULT_TERRAIN_CHUNK_CONFIG.gridRadius
      )
    )
  );

  return {
    chunkWidth: mergedTerrain.width,
    chunkDepth: mergedTerrain.depth,
    resolution: mergedTerrain.resolution,
    gridRadius,
    seed: mergedTerrain.seed,
    terrainConfig: mergedTerrain,
  };
}

/**
 * Canonical integer chunk key string.
 */
export function getTerrainChunkKey(cx: number, cz: number): string {
  return `${Math.trunc(cx)},${Math.trunc(cz)}`;
}

/**
 * Chunk-center convention:
 * - World origin (0, 0) is the center of chunk (0, 0).
 * - Chunk (cx, cz) has world center (cx * chunkWidth, cz * chunkDepth)
 *   and occupies [centerX - chunkWidth/2, centerX + chunkWidth/2] x [centerZ - chunkDepth/2, centerZ + chunkDepth/2].
 */
export function getChunkCenterWorld(
  coord: TerrainChunkCoord,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): { x: number; z: number } {
  return {
    x: coord.cx * config.chunkWidth,
    z: coord.cz * config.chunkDepth,
  };
}

export function getChunkBounds(
  coord: TerrainChunkCoord,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): TerrainChunkBounds {
  const halfW = config.chunkWidth * 0.5;
  const halfD = config.chunkDepth * 0.5;
  const centerX = coord.cx * config.chunkWidth;
  const centerZ = coord.cz * config.chunkDepth;
  return {
    minX: centerX - halfW,
    maxX: centerX + halfW,
    minZ: centerZ - halfD,
    maxZ: centerZ + halfD,
    centerX,
    centerZ,
  };
}

/**
 * Maps a global world (wx, wz) coordinate to its owning integer chunk (cx, cz).
 * Uses half-open chunk intervals [minX, maxX) x [minZ, maxZ) centered at (0, 0).
 */
export function worldToChunkCoord(
  worldX: number,
  worldZ: number,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): TerrainChunkCoord {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) {
    return { cx: 0, cz: 0 };
  }
  const cx = Math.floor(worldX / config.chunkWidth + 0.5);
  const cz = Math.floor(worldZ / config.chunkDepth + 0.5);
  return { cx: cx === 0 ? 0 : cx, cz: cz === 0 ? 0 : cz };
}

/**
 * Converts global world coordinates (wx, wz) to chunk-center-relative local coordinates
 * in [-chunkWidth/2, +chunkWidth/2] x [-chunkDepth/2, +chunkDepth/2].
 */
export function worldToChunkLocal(
  worldX: number,
  worldZ: number,
  coord: TerrainChunkCoord,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): { localX: number; localZ: number } {
  return {
    localX: worldX - coord.cx * config.chunkWidth,
    localZ: worldZ - coord.cz * config.chunkDepth,
  };
}

/**
 * Converts chunk-center-relative local coordinates back into global world coordinates.
 */
export function chunkLocalToWorld(
  localX: number,
  localZ: number,
  coord: TerrainChunkCoord,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): { worldX: number; worldZ: number } {
  return {
    worldX: coord.cx * config.chunkWidth + localX,
    worldZ: coord.cz * config.chunkDepth + localZ,
  };
}

/**
 * Computes exact, IEEE-754-identical global world coordinates for grid vertex (ix, iz)
 * in chunk (cx, cz) via integer global lattice indices gx = cx * resolution + ix.
 * Neighboring chunks sharing a boundary pass identical (gx, gz) and thus receive
 * bit-for-bit identical world coordinates.
 */
export function getGlobalGridWorldCoords(
  globalVertX: number,
  globalVertZ: number,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): { worldX: number; worldZ: number } {
  const halfRes = config.resolution * 0.5;
  return {
    worldX: ((globalVertX - halfRes) * config.chunkWidth) / config.resolution,
    worldZ: ((globalVertZ - halfRes) * config.chunkDepth) / config.resolution,
  };
}

export function getChunkVertexWorldCoords(
  coord: TerrainChunkCoord,
  ix: number,
  iz: number,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): { worldX: number; worldZ: number } {
  const gx = coord.cx * config.resolution + ix;
  const gz = coord.cz * config.resolution + iz;
  return getGlobalGridWorldCoords(gx, gz, config);
}

export function getChunkVertexLocalCoords(
  ix: number,
  iz: number,
  config: TerrainChunkConfig = DEFAULT_TERRAIN_CHUNK_CONFIG
): { localX: number; localZ: number } {
  const halfRes = config.resolution * 0.5;
  return {
    localX: ((ix - halfRes) * config.chunkWidth) / config.resolution,
    localZ: ((iz - halfRes) * config.chunkDepth) / config.resolution,
  };
}
