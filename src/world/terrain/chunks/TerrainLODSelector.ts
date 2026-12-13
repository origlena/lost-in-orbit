import { TerrainChunkConfig, TerrainChunkCoord } from './TerrainChunkTypes';
import {
  getLODLatticeStep,
  TerrainLODLevel,
  TerrainStreamingConfig,
} from './TerrainStreamingConfig';

/**
 * Stitch ratio per cardinal border edge of a chunk:
 * - 1: neighbor has same or higher detail (no coarsening needed on this edge)
 * - 2: neighbor is 1 LOD tier coarser (e.g. HIGH next to MEDIUM, MEDIUM next to LOW)
 * - 4: neighbor is 2 LOD tiers coarser (HIGH next to LOW)
 */
export type EdgeStitchRatio = 1 | 2 | 4;

export interface TerrainChunkEdgeStitch {
  /** -Z border edge (neighbor cx, cz - 1) */
  north: EdgeStitchRatio;
  /** +Z border edge (neighbor cx, cz + 1) */
  south: EdgeStitchRatio;
  /** -X border edge (neighbor cx - 1, cz) */
  west: EdgeStitchRatio;
  /** +X border edge (neighbor cx + 1, cz) */
  east: EdgeStitchRatio;
}

export const DEFAULT_EDGE_STITCH: Readonly<TerrainChunkEdgeStitch> = {
  north: 1,
  south: 1,
  west: 1,
  east: 1,
};

export function edgeStitchEquals(
  a: TerrainChunkEdgeStitch,
  b: TerrainChunkEdgeStitch
): boolean {
  return (
    a.north === b.north &&
    a.south === b.south &&
    a.west === b.west &&
    a.east === b.east
  );
}

/**
 * Integer Chebyshev chunk distance between two chunk coordinates.
 */
export function getChunkChebyshevDistance(
  a: TerrainChunkCoord,
  b: TerrainChunkCoord
): number {
  return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cz - b.cz));
}

/**
 * Continuous Chebyshev distance (in chunk units) from the player's world position
 * to the center of chunk `(cx, cz)`.
 * Used by LOD hysteresis so transitions occur smoothly with a deadband buffer.
 */
export function getContinuousChunkDistance(
  playerWorldX: number,
  playerWorldZ: number,
  coord: TerrainChunkCoord,
  chunkConfig: TerrainChunkConfig
): number {
  const playerChunkX = playerWorldX / chunkConfig.chunkWidth;
  const playerChunkZ = playerWorldZ / chunkConfig.chunkDepth;
  return Math.max(
    Math.abs(coord.cx - playerChunkX),
    Math.abs(coord.cz - playerChunkZ)
  );
}

/**
 * Deterministic LOD selection with hysteresis deadband around ring thresholds.
 *
 * Guarantee:
 * - Any chunk within the player's immediate 3x3 integer neighborhood
 *   (`chebyshev <= highDetailRadius`) is ALWAYS HIGH LOD so local terrain & physics
 *   match highest visual fidelity.
 * - Beyond that, continuous chunk distance with hysteresis deadband prevents
 *   rapid HIGH<->MEDIUM or MEDIUM<->LOW oscillation when pacing across a boundary.
 */
export function selectChunkLOD(
  coord: TerrainChunkCoord,
  playerChunk: TerrainChunkCoord,
  playerWorldX: number,
  playerWorldZ: number,
  chunkConfig: TerrainChunkConfig,
  streamingConfig: TerrainStreamingConfig,
  currentLOD: TerrainLODLevel | null = null
): TerrainLODLevel {
  const intDist = getChunkChebyshevDistance(coord, playerChunk);
  if (intDist <= streamingConfig.highDetailRadius) {
    return TerrainLODLevel.HIGH;
  }

  const dist = getContinuousChunkDistance(
    playerWorldX,
    playerWorldZ,
    coord,
    chunkConfig
  );
  const h = streamingConfig.lodHysteresisChunks;

  // Center-to-center threshold equivalents for integer rings:
  // A chunk at ring r has continuous distance in [r - 0.5, r + 0.5] as player moves inside center chunk.
  const highCutoff = streamingConfig.highDetailRadius + 0.5;
  const mediumCutoff = streamingConfig.mediumDetailRadius + 0.5;

  if (currentLOD === null) {
    if (dist <= highCutoff) return TerrainLODLevel.HIGH;
    if (intDist <= streamingConfig.mediumDetailRadius || dist <= mediumCutoff) {
      return TerrainLODLevel.MEDIUM;
    }
    return TerrainLODLevel.LOW;
  }

  if (currentLOD === TerrainLODLevel.HIGH) {
    if (dist <= highCutoff + h) return TerrainLODLevel.HIGH;
    if (dist <= mediumCutoff + h) return TerrainLODLevel.MEDIUM;
    return TerrainLODLevel.LOW;
  }

  if (currentLOD === TerrainLODLevel.MEDIUM) {
    if (dist < highCutoff - h) return TerrainLODLevel.HIGH;
    if (dist <= mediumCutoff + h) return TerrainLODLevel.MEDIUM;
    return TerrainLODLevel.LOW;
  }

  // currentLOD === TerrainLODLevel.LOW
  if (dist < highCutoff - h) return TerrainLODLevel.HIGH;
  if (dist < mediumCutoff - h) return TerrainLODLevel.MEDIUM;
  return TerrainLODLevel.LOW;
}

/**
 * Determines whether an existing loaded chunk should be unloaded based on
 * integer Chebyshev distance and continuous hysteresis.
 */
export function shouldUnloadChunk(
  coord: TerrainChunkCoord,
  playerChunk: TerrainChunkCoord,
  playerWorldX: number,
  playerWorldZ: number,
  chunkConfig: TerrainChunkConfig,
  streamingConfig: TerrainStreamingConfig
): boolean {
  const intDist = getChunkChebyshevDistance(coord, playerChunk);
  if (intDist <= streamingConfig.lowDetailRadius) {
    return false;
  }
  if (intDist > streamingConfig.unloadRadius) {
    return true;
  }
  // In the buffer band (lowDetailRadius < intDist <= unloadRadius), only unload
  // once continuous distance exceeds unloadRadius + hysteresis.
  const dist = getContinuousChunkDistance(
    playerWorldX,
    playerWorldZ,
    coord,
    chunkConfig
  );
  return dist > streamingConfig.unloadRadius + streamingConfig.lodHysteresisChunks;
}

/**
 * Computes the edge stitch ratio for one border edge given this chunk's LOD
 * and the cardinal neighbor's LOD (if active).
 * Only the FINER chunk stitches to match a COARSER neighbor (`neighborStep > selfStep`).
 */
export function computeSingleEdgeStitchRatio(
  selfLOD: TerrainLODLevel,
  neighborLOD: TerrainLODLevel | null
): EdgeStitchRatio {
  if (!neighborLOD) return 1;
  const selfStep = getLODLatticeStep(selfLOD);
  const neighborStep = getLODLatticeStep(neighborLOD);
  if (neighborStep <= selfStep) return 1;
  const ratio = neighborStep / selfStep;
  if (ratio === 4) return 4;
  if (ratio === 2) return 2;
  return 1;
}

/**
 * Computes cardinal edge stitch ratios for a chunk given a neighbor LOD lookup.
 */
export function computeChunkEdgeStitch(
  coord: TerrainChunkCoord,
  selfLOD: TerrainLODLevel,
  getNeighborLOD: (cx: number, cz: number) => TerrainLODLevel | null
): TerrainChunkEdgeStitch {
  return {
    north: computeSingleEdgeStitchRatio(
      selfLOD,
      getNeighborLOD(coord.cx, coord.cz - 1)
    ),
    south: computeSingleEdgeStitchRatio(
      selfLOD,
      getNeighborLOD(coord.cx, coord.cz + 1)
    ),
    west: computeSingleEdgeStitchRatio(
      selfLOD,
      getNeighborLOD(coord.cx - 1, coord.cz)
    ),
    east: computeSingleEdgeStitchRatio(
      selfLOD,
      getNeighborLOD(coord.cx + 1, coord.cz)
    ),
  };
}
