import {
  evaluateDeterministicTerrainHeight,
  TerrainHeightfieldData,
  TerrainSurfaceQueryResult,
} from '../TerrainGenerator';
import {
  getChunkBounds,
  getChunkVertexWorldCoords,
  getGlobalGridWorldCoords,
} from './TerrainChunkConfig';
import { TerrainChunkConfig, TerrainChunkCoord } from './TerrainChunkTypes';
import {
  getLODLatticeStep,
  getLODSegmentCount,
  TerrainLODLevel,
} from './TerrainStreamingConfig';

/**
 * Generates deterministic heightfield grid data for chunk `(cx, cz)` at the requested LOD.
 * Coarse LODs sample exact integer multiples of the base HIGH lattice step (`step = 1 | 2 | 4`),
 * guaranteeing bit-for-bit identical world coordinates and heights on every shared vertex
 * across adjacent chunks of equal or differing LOD levels.
 */
export function generateTerrainChunkHeightfieldForLOD(
  coord: TerrainChunkCoord,
  chunkConfig: TerrainChunkConfig,
  lod: TerrainLODLevel = TerrainLODLevel.HIGH
): TerrainHeightfieldData {
  const cx = Math.trunc(coord.cx);
  const cz = Math.trunc(coord.cz);
  const baseRes = chunkConfig.resolution;
  const step = getLODLatticeStep(lod);
  const segs = getLODSegmentCount(baseRes, lod);
  const cols = segs + 1;
  const rows = segs + 1;
  const bounds = getChunkBounds({ cx, cz }, chunkConfig);
  const cellWidth = chunkConfig.chunkWidth / segs;
  const cellDepth = chunkConfig.chunkDepth / segs;

  const heights = new Float32Array(cols * rows);
  let minHeight = Infinity;
  let maxHeight = -Infinity;

  const useExactLatticeSubsample = baseRes % step === 0 && segs * step === baseRes;

  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      let worldX: number;
      let worldZ: number;
      if (useExactLatticeSubsample) {
        const coords = getChunkVertexWorldCoords(
          { cx, cz },
          ix * step,
          iz * step,
          chunkConfig
        );
        worldX = coords.worldX;
        worldZ = coords.worldZ;
      } else {
        worldX = bounds.minX + (ix / segs) * chunkConfig.chunkWidth;
        worldZ = bounds.minZ + (iz / segs) * chunkConfig.chunkDepth;
      }

      const h = evaluateDeterministicTerrainHeight(
        worldX,
        worldZ,
        chunkConfig.terrainConfig
      );
      heights[iz * cols + ix] = h;
      if (h < minHeight) minHeight = h;
      if (h > maxHeight) maxHeight = h;
    }
  }

  return {
    config: chunkConfig.terrainConfig,
    cols,
    rows,
    minX: bounds.minX,
    maxX: bounds.maxX,
    minZ: bounds.minZ,
    maxZ: bounds.maxZ,
    cellWidth,
    cellDepth,
    heights,
    minHeight,
    maxHeight,
  };
}

/**
 * Generates deterministic HIGH-resolution heightfield grid data for chunk `(cx, cz)`.
 * Preserves exact Stage 2.0B.3.1 signature and output.
 */
export function generateTerrainChunkHeightfield(
  coord: TerrainChunkCoord,
  chunkConfig: TerrainChunkConfig
): TerrainHeightfieldData {
  return generateTerrainChunkHeightfieldForLOD(
    coord,
    chunkConfig,
    TerrainLODLevel.HIGH
  );
}

/**
 * Evaluates exact deterministic terrain height at a global integer vertex lattice index.
 * Used for boundary-aware vertex normal computation across chunk borders.
 */
export function evaluateChunkGridHeight(
  globalVertX: number,
  globalVertZ: number,
  chunkConfig: TerrainChunkConfig
): number {
  const { worldX, worldZ } = getGlobalGridWorldCoords(
    globalVertX,
    globalVertZ,
    chunkConfig
  );
  return evaluateDeterministicTerrainHeight(
    worldX,
    worldZ,
    chunkConfig.terrainConfig
  );
}

/**
 * LOD-independent authoritative surface height & normal query evaluated directly on the
 * canonical HIGH-resolution global vertex lattice using the exact same triangle split
 * `(A, B, C) / (C, B, D)` as `sampleTerrainSurface`.
 *
 * Guarantees that player physics, landing, and slope queries produce identical results
 * regardless of whether the owning chunk is HIGH, MEDIUM, LOW, QUEUED, or ABSENT.
 */
export function sampleAuthoritativeGlobalSurface(
  worldX: number,
  worldZ: number,
  chunkConfig: TerrainChunkConfig,
  out?: TerrainSurfaceQueryResult
): TerrainSurfaceQueryResult {
  const target: TerrainSurfaceQueryResult = out ?? {
    inBounds: false,
    height: null,
    normal: { x: 0, y: 1, z: 0 },
    slopeY: 1,
  };

  if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) {
    target.inBounds = false;
    target.height = null;
    target.normal.x = 0;
    target.normal.y = 1;
    target.normal.z = 0;
    target.slopeY = 1;
    return target;
  }

  const res = chunkConfig.resolution;
  const halfRes = res * 0.5;
  const cw = chunkConfig.chunkWidth / res;
  const cd = chunkConfig.chunkDepth / res;

  // Map global world coordinate into continuous global HIGH-resolution lattice coordinates
  const fx = (worldX * res) / chunkConfig.chunkWidth + halfRes;
  const fz = (worldZ * res) / chunkConfig.chunkDepth + halfRes;
  const gx0 = Math.floor(fx);
  const gz0 = Math.floor(fz);
  const u = Math.max(0, Math.min(1, fx - gx0));
  const v = Math.max(0, Math.min(1, fz - gz0));

  // Match Float32Array precision of HIGH chunk heightfields
  const hA = Math.fround(evaluateChunkGridHeight(gx0, gz0, chunkConfig));
  const hB = Math.fround(evaluateChunkGridHeight(gx0, gz0 + 1, chunkConfig));
  const hC = Math.fround(evaluateChunkGridHeight(gx0 + 1, gz0, chunkConfig));
  const hD = Math.fround(evaluateChunkGridHeight(gx0 + 1, gz0 + 1, chunkConfig));

  let height: number;
  let nx: number;
  let ny: number;
  let nz: number;

  if (u + v <= 1) {
    height = hA + u * (hC - hA) + v * (hB - hA);
    const abY = hB - hA;
    const acY = hC - hA;
    nx = -cd * acY;
    ny = cd * cw;
    nz = -cw * abY;
  } else {
    const wC = 1 - v;
    const wB = 1 - u;
    const wD = u + v - 1;
    height = wC * hC + wB * hB + wD * hD;
    const cbY = hB - hC;
    const cdY = hD - hC;
    nx = cd * (cbY - cdY);
    ny = cw * cd;
    nz = -cw * cdY;
  }

  const len = Math.hypot(nx, ny, nz) || 1;
  target.inBounds = true;
  target.height = height;
  target.normal.x = nx / len;
  target.normal.y = ny / len;
  target.normal.z = nz / len;
  target.slopeY = target.normal.y;
  return target;
}
