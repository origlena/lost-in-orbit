import { Vec3 } from '../../engine/types';
import {
  applyGradedLandmarkPads,
  evaluateRegionalMacroOffset,
} from './TerrainBiomeSystem';
import { normalizeTerrainConfig, TerrainPrototypeConfig } from './TerrainConfig';
import { fbmTerrain2D, quintic, smoothValueNoise2D } from './TerrainNoise';

export interface TerrainHeightfieldData {
  config: TerrainPrototypeConfig;
  cols: number;
  rows: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cellWidth: number;
  cellDepth: number;
  heights: Float32Array;
  minHeight: number;
  maxHeight: number;
}

export interface TerrainSurfaceQueryResult {
  inBounds: boolean;
  height: number | null;
  normal: Vec3;
  slopeY: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes the deterministic continuous terrain elevation at world (wx, wz).
 * Always bounded within [baseHeight - heightScale, baseHeight + heightScale].
 */
export function evaluateDeterministicTerrainHeight(
  wx: number,
  wz: number,
  config: TerrainPrototypeConfig
): number {
  const macro = fbmTerrain2D(
    wx * config.noiseFrequency,
    wz * config.noiseFrequency,
    config.seed,
    config.noiseOctaves,
    config.surfaceRoughness
  );
  const broadBasin = smoothValueNoise2D(
    wx * config.noiseFrequency * 0.45 + 17.3,
    wz * config.noiseFrequency * 0.45 - 11.7,
    config.seed + 733
  );

  // Shape natural glacial swells (-1..1), shallow basins, and a NW glacial escarpment ridge (>38 deg)
  const centeredMacro = (macro - 0.5) * 2;
  const depression = (broadBasin - 0.48) * 0.65;
  const rx = wx - -22;
  const rz = wz - -18;
  const proj = rx * -0.72 + rz * -0.69;
  const perp = rx * -0.69 - rz * -0.72;
  const ridgeAlong = Math.exp(-(perp * perp) / (2 * 11 * 11));
  const escarpment = (0.5 + 0.5 * Math.tanh(proj / 2.5)) * 0.9 * ridgeAlong;
  const regionalMacro =
    config.width >= 100 ? evaluateRegionalMacroOffset(wx, wz) / Math.max(1, config.heightScale) : 0;
  const rawOffset =
    clamp(centeredMacro * 0.8 + depression * 0.32 + escarpment + regionalMacro, -1, 1) *
    config.heightScale;

  // Smooth flat-to-rolling transition around player spawn so spawn is safe and level
  const distFromSpawn = Math.hypot(wx - config.spawnX, wz - config.spawnZ);
  let spawnBlend = 1;
  if (config.spawnFlatRadius > 0) {
    const innerFlat = config.spawnFlatRadius * 0.42;
    const outerRim = config.spawnFlatRadius * 1.65;
    if (distFromSpawn <= innerFlat) {
      spawnBlend = 0;
    } else if (distFromSpawn < outerRim) {
      spawnBlend = quintic((distFromSpawn - innerFlat) / (outerRim - innerFlat));
    }
  }

  const proceduralHeight = config.baseHeight + rawOffset * spawnBlend;
  return applyGradedLandmarkPads(wx, wz, proceduralHeight, config);
}

/**
 * Generates deterministic heightfield grid data for one smooth prototype terrain tile.
 */
export function generateTerrainHeightfield(
  partialConfig: Partial<TerrainPrototypeConfig> = {}
): TerrainHeightfieldData {
  const config = normalizeTerrainConfig(partialConfig);
  const cols = config.resolution + 1;
  const rows = config.resolution + 1;
  const minX = -config.width * 0.5;
  const maxX = config.width * 0.5;
  const minZ = -config.depth * 0.5;
  const maxZ = config.depth * 0.5;
  const cellWidth = config.width / config.resolution;
  const cellDepth = config.depth / config.resolution;

  const heights = new Float32Array(cols * rows);
  let minHeight = Infinity;
  let maxHeight = -Infinity;

  for (let iz = 0; iz < rows; iz++) {
    const wz = minZ + iz * cellDepth;
    for (let ix = 0; ix < cols; ix++) {
      const wx = minX + ix * cellWidth;
      const h = evaluateDeterministicTerrainHeight(wx, wz, config);
      heights[iz * cols + ix] = h;
      if (h < minHeight) minHeight = h;
      if (h > maxHeight) maxHeight = h;
    }
  }

  return {
    config,
    cols,
    rows,
    minX,
    maxX,
    minZ,
    maxZ,
    cellWidth,
    cellDepth,
    heights,
    minHeight,
    maxHeight,
  };
}

/**
 * Samples the exact triangulated height and surface normal directly from generated
 * terrain grid data, matching the BufferGeometry quad split `(a, b, c)` / `(c, b, d)`
 * so collision and visual geometry agree without floating or sinking.
 * Accepts an optional `out` buffer to avoid allocations inside the physics loop.
 */
export function sampleTerrainSurface(
  field: TerrainHeightfieldData,
  worldX: number,
  worldZ: number,
  out?: TerrainSurfaceQueryResult
): TerrainSurfaceQueryResult {
  const target: TerrainSurfaceQueryResult = out ?? {
    inBounds: false,
    height: null,
    normal: { x: 0, y: 1, z: 0 },
    slopeY: 1,
  };

  if (
    !Number.isFinite(worldX) ||
    !Number.isFinite(worldZ) ||
    worldX < field.minX ||
    worldX > field.maxX ||
    worldZ < field.minZ ||
    worldZ > field.maxZ
  ) {
    target.inBounds = false;
    target.height = null;
    target.normal.x = 0;
    target.normal.y = 1;
    target.normal.z = 0;
    target.slopeY = 1;
    return target;
  }

  const maxCol = field.cols - 2;
  const maxRow = field.rows - 2;
  const gx = (worldX - field.minX) / field.cellWidth;
  const gz = (worldZ - field.minZ) / field.cellDepth;

  const ix = Math.max(0, Math.min(maxCol, Math.floor(gx)));
  const iz = Math.max(0, Math.min(maxRow, Math.floor(gz)));
  const u = Math.max(0, Math.min(1, gx - ix));
  const v = Math.max(0, Math.min(1, gz - iz));

  const cols = field.cols;
  const hA = field.heights[iz * cols + ix]; // (0, 0)
  const hB = field.heights[(iz + 1) * cols + ix]; // (0, 1)
  const hC = field.heights[iz * cols + (ix + 1)]; // (1, 0)
  const hD = field.heights[(iz + 1) * cols + (ix + 1)]; // (1, 1)

  const cw = field.cellWidth;
  const cd = field.cellDepth;

  let height: number;
  let nx: number;
  let ny: number;
  let nz: number;

  if (u + v <= 1) {
    // Triangle (A, B, C): A=(0,hA,0), B=(0,hB,cd), C=(cw,hC,0)
    height = hA + u * (hC - hA) + v * (hB - hA);
    // (B - A) x (C - A) = (0, hB - hA, cd) x (cw, hC - hA, 0)
    const abY = hB - hA;
    const acY = hC - hA;
    nx = -cd * acY;
    ny = cd * cw;
    nz = -cw * abY;
  } else {
    // Triangle (C, B, D): C=(cw,hC,0), B=(0,hB,cd), D=(cw,hD,cd)
    const wC = 1 - v;
    const wB = 1 - u;
    const wD = u + v - 1;
    height = wC * hC + wB * hB + wD * hD;
    // (B - C) x (D - C) = (-cw, hB - hC, cd) x (0, hD - hC, cd)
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
