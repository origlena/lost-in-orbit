import * as THREE from 'three';
import { classifyNova7Biome } from '../TerrainBiomeSystem';
import { TerrainHeightfieldData } from '../TerrainGenerator';
import { smoothValueNoise2D } from '../TerrainNoise';
import {
  getChunkVertexLocalCoords,
  getChunkVertexWorldCoords,
} from './TerrainChunkConfig';
import { evaluateChunkGridHeight } from './TerrainChunkGenerator';
import { TerrainChunkConfig, TerrainChunkCoord } from './TerrainChunkTypes';
import {
  DEFAULT_EDGE_STITCH,
  EdgeStitchRatio,
  TerrainChunkEdgeStitch,
} from './TerrainLODSelector';
import { getLODLatticeStep, TerrainLODLevel } from './TerrainStreamingConfig';

function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

// Restrained NOVA-7 multi-biome palette shared consistently across all chunks
const COLOR_DEPRESSION: [number, number, number] = [0.16, 0.27, 0.44];
const COLOR_MID_ICE: [number, number, number] = [0.37, 0.52, 0.69];
const COLOR_RIDGE_SNOW: [number, number, number] = [0.64, 0.77, 0.89];
const COLOR_BASALT_ROCK: [number, number, number] = [0.18, 0.21, 0.28];
const COLOR_CRYSTAL_VEIN: [number, number, number] = [0.16, 0.62, 0.78];
const COLOR_LANDING_REGOLITH: [number, number, number] = [0.33, 0.40, 0.52];
const COLOR_HANGAR_ALLOY: [number, number, number] = [0.27, 0.34, 0.43];

function sanitizeStitchRatio(
  ratio: EdgeStitchRatio | number | undefined,
  segs: number
): 1 | 2 | 4 {
  if (ratio === 4 && segs >= 4 && segs % 4 === 0) return 4;
  if (ratio === 2 && segs >= 2 && segs % 2 === 0) return 2;
  return 1;
}

/**
 * Builds watertight, CCW (+Y facing), zero-T-junction triangle indices for a chunk grid
 * with arbitrary cardinal LOD stitch ratios (`north`, `south`, `west`, `east` in `{1, 2, 4}`).
 *
 * Geometry partition:
 * - Interior box `[1..cols-2] x [1..rows-2]` uses uniform standard quads.
 * - The 1-cell border collar is partitioned along the 4 corner diagonals
 *   `(0,0)-(1,1)`, `(cols-1,0)-(cols-2,1)`, `(0,rows-1)-(1,rows-2)`, `(cols-1,rows-1)-(cols-2,rows-2)`
 *   into 4 strictly disjoint trapezoids (North, South, West, East).
 * - Each trapezoid stitches independently to its neighbor's stitch ratio (1, 2, or 4),
 *   eliminating all T-junctions across HIGH<->HIGH, HIGH<->MEDIUM, MEDIUM<->MEDIUM,
 *   MEDIUM<->LOW, LOW<->LOW, HIGH<->LOW, and mixed 4-chunk corner intersections.
 */
export function buildStitchedTerrainIndices(
  cols: number,
  rows: number,
  stitch: TerrainChunkEdgeStitch = DEFAULT_EDGE_STITCH
): Uint16Array | Uint32Array {
  const segsX = cols - 1;
  const segsZ = rows - 1;
  const rN = sanitizeStitchRatio(stitch.north, segsX);
  const rS = sanitizeStitchRatio(stitch.south, segsX);
  const rW = sanitizeStitchRatio(stitch.west, segsZ);
  const rE = sanitizeStitchRatio(stitch.east, segsZ);
  const vertexCount = cols * rows;

  // Fast path: uniform unstitched chunk (exact legacy Stage 2.0B.3.1 topology)
  if (rN === 1 && rS === 1 && rW === 1 && rE === 1) {
    const indexCount = segsX * segsZ * 6;
    const indices =
      vertexCount <= 65535
        ? new Uint16Array(indexCount)
        : new Uint32Array(indexCount);
    let ptr = 0;
    for (let iz = 0; iz < segsZ; iz++) {
      for (let ix = 0; ix < segsX; ix++) {
        const a = iz * cols + ix;
        const b = (iz + 1) * cols + ix;
        const c = iz * cols + (ix + 1);
        const d = (iz + 1) * cols + (ix + 1);
        indices[ptr++] = a;
        indices[ptr++] = b;
        indices[ptr++] = c;
        indices[ptr++] = c;
        indices[ptr++] = b;
        indices[ptr++] = d;
      }
    }
    return indices;
  }

  const out: number[] = [];
  const vIdx = (x: number, z: number): number => z * cols + x;
  const pushTri = (i0: number, i1: number, i2: number): void => {
    out.push(i0, i1, i2);
  };

  // 1. Interior box [1 .. cols-2] x [1 .. rows-2]
  for (let iz = 1; iz < rows - 2; iz++) {
    for (let ix = 1; ix < cols - 2; ix++) {
      const a = vIdx(ix, iz);
      const b = vIdx(ix, iz + 1);
      const c = vIdx(ix + 1, iz);
      const d = vIdx(ix + 1, iz + 1);
      pushTri(a, b, c);
      pushTri(c, b, d);
    }
  }

  // 2. North border trapezoid (outer iz = 0, inner iz = 1)
  if (rN === 1) {
    pushTri(vIdx(0, 0), vIdx(1, 1), vIdx(1, 0));
    for (let ix = 1; ix < cols - 2; ix++) {
      pushTri(vIdx(ix, 0), vIdx(ix, 1), vIdx(ix + 1, 0));
      pushTri(vIdx(ix + 1, 0), vIdx(ix, 1), vIdx(ix + 1, 1));
    }
    pushTri(vIdx(cols - 2, 0), vIdx(cols - 2, 1), vIdx(cols - 1, 0));
  } else {
    for (let x0 = 0; x0 < segsX; x0 += rN) {
      const x1 = x0 + rN;
      const xMid = x0 + (rN >> 1);
      const o0 = vIdx(x0, 0);
      const o1 = vIdx(x1, 0);
      pushTri(o0, vIdx(xMid, 1), o1);
      const leftStart = Math.max(1, x0);
      for (let x = leftStart; x < xMid; x++) {
        pushTri(o0, vIdx(x, 1), vIdx(x + 1, 1));
      }
      const rightEnd = Math.min(cols - 2, x1);
      for (let x = xMid; x < rightEnd; x++) {
        pushTri(o1, vIdx(x, 1), vIdx(x + 1, 1));
      }
    }
  }

  // 3. South border trapezoid (outer iz = rows-1, inner iz = rows-2)
  const zO = rows - 1;
  const zI = rows - 2;
  if (rS === 1) {
    pushTri(vIdx(0, zO), vIdx(1, zO), vIdx(1, zI));
    for (let ix = 1; ix < cols - 2; ix++) {
      pushTri(vIdx(ix, zI), vIdx(ix, zO), vIdx(ix + 1, zI));
      pushTri(vIdx(ix + 1, zI), vIdx(ix, zO), vIdx(ix + 1, zO));
    }
    pushTri(vIdx(cols - 2, zI), vIdx(cols - 2, zO), vIdx(cols - 1, zO));
  } else {
    for (let x0 = 0; x0 < segsX; x0 += rS) {
      const x1 = x0 + rS;
      const xMid = x0 + (rS >> 1);
      const o0 = vIdx(x0, zO);
      const o1 = vIdx(x1, zO);
      pushTri(o0, o1, vIdx(xMid, zI));
      const leftStart = Math.max(1, x0);
      for (let x = leftStart; x < xMid; x++) {
        pushTri(o0, vIdx(x + 1, zI), vIdx(x, zI));
      }
      const rightEnd = Math.min(cols - 2, x1);
      for (let x = xMid; x < rightEnd; x++) {
        pushTri(o1, vIdx(x + 1, zI), vIdx(x, zI));
      }
    }
  }

  // 4. West border trapezoid (outer ix = 0, inner ix = 1)
  if (rW === 1) {
    pushTri(vIdx(0, 0), vIdx(0, 1), vIdx(1, 1));
    for (let iz = 1; iz < rows - 2; iz++) {
      pushTri(vIdx(0, iz), vIdx(0, iz + 1), vIdx(1, iz));
      pushTri(vIdx(1, iz), vIdx(0, iz + 1), vIdx(1, iz + 1));
    }
    pushTri(vIdx(0, rows - 2), vIdx(0, rows - 1), vIdx(1, rows - 2));
  } else {
    for (let z0 = 0; z0 < segsZ; z0 += rW) {
      const z1 = z0 + rW;
      const zMid = z0 + (rW >> 1);
      const o0 = vIdx(0, z0);
      const o1 = vIdx(0, z1);
      pushTri(o0, o1, vIdx(1, zMid));
      const topStart = Math.max(1, z0);
      for (let z = topStart; z < zMid; z++) {
        pushTri(o0, vIdx(1, z + 1), vIdx(1, z));
      }
      const bottomEnd = Math.min(rows - 2, z1);
      for (let z = zMid; z < bottomEnd; z++) {
        pushTri(o1, vIdx(1, z + 1), vIdx(1, z));
      }
    }
  }

  // 5. East border trapezoid (outer ix = cols-1, inner ix = cols-2)
  const xO = cols - 1;
  const xI = cols - 2;
  if (rE === 1) {
    pushTri(vIdx(xO, 0), vIdx(xI, 1), vIdx(xO, 1));
    for (let iz = 1; iz < rows - 2; iz++) {
      pushTri(vIdx(xI, iz), vIdx(xI, iz + 1), vIdx(xO, iz));
      pushTri(vIdx(xO, iz), vIdx(xI, iz + 1), vIdx(xO, iz + 1));
    }
    pushTri(vIdx(xI, rows - 2), vIdx(xO, rows - 1), vIdx(xO, rows - 2));
  } else {
    for (let z0 = 0; z0 < segsZ; z0 += rE) {
      const z1 = z0 + rE;
      const zMid = z0 + (rE >> 1);
      const o0 = vIdx(xO, z0);
      const o1 = vIdx(xO, z1);
      pushTri(o0, vIdx(xI, zMid), o1);
      const topStart = Math.max(1, z0);
      for (let z = topStart; z < zMid; z++) {
        pushTri(o0, vIdx(xI, z), vIdx(xI, z + 1));
      }
      const bottomEnd = Math.min(rows - 2, z1);
      for (let z = zMid; z < bottomEnd; z++) {
        pushTri(o1, vIdx(xI, z), vIdx(xI, z + 1));
      }
    }
  }

  return vertexCount <= 65535 ? new Uint16Array(out) : new Uint32Array(out);
}

/**
 * Lightweight index-buffer-only neighbor restitch when an adjacent chunk changes LOD.
 * Avoids rebuilding vertex positions, normals, UVs, or biome colors.
 */
export function updateTerrainChunkEdgeStitch(
  geometry: THREE.BufferGeometry,
  cols: number,
  rows: number,
  stitch: TerrainChunkEdgeStitch
): void {
  const nextIndices = buildStitchedTerrainIndices(cols, rows, stitch);
  geometry.setIndex(new THREE.BufferAttribute(nextIndices, 1));
}

/**
 * Builds an indexed, non-voxel BufferGeometry for chunk `(cx, cz)` at the specified LOD
 * and cardinal edge stitch configuration in chunk-center-relative local space.
 *
 * Seam-free guarantees:
 * - Shared border vertices use identical global lattice heights and positions across LODs.
 * - Border vertex normals always evaluate the canonical fine (step=1) 1-ring global stencil
 *   so lighting matches seamlessly even across HIGH<->MEDIUM, MEDIUM<->LOW, and HIGH<->LOW seams.
 * - Vertex colors normalize against global height, global normal, and world-space biome fields.
 */
export function buildTerrainChunkGeometry(
  coord: TerrainChunkCoord,
  field: TerrainHeightfieldData,
  chunkConfig: TerrainChunkConfig,
  lod: TerrainLODLevel = TerrainLODLevel.HIGH,
  edgeStitch: TerrainChunkEdgeStitch = DEFAULT_EDGE_STITCH
): THREE.BufferGeometry {
  const cx = Math.trunc(coord.cx);
  const cz = Math.trunc(coord.cz);
  const { cols, rows, cellWidth, cellDepth, heights } = field;
  const baseRes = chunkConfig.resolution;
  const step = getLODLatticeStep(lod);
  const segsX = cols - 1;
  const segsZ = rows - 1;
  const useExactLattice =
    baseRes % step === 0 && segsX * step === baseRes && segsZ * step === baseRes;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const colors = new Float32Array(vertexCount * 3);

  const tCfg = chunkConfig.terrainConfig;
  const minGlobalH = tCfg.baseHeight - tCfg.heightScale;
  const globalSpan = Math.max(0.01, tCfg.heightScale * 2);

  // Fine canonical 1-ring stencil spacing (used on borders so normals match across differing LODs)
  const fineCellW = chunkConfig.chunkWidth / baseRes;
  const fineCellD = chunkConfig.chunkDepth / baseRes;
  const invFineSpanX = 1 / (2 * fineCellW);
  const invFineSpanZ = 1 / (2 * fineCellD);
  const invLocalSpanX = 1 / (2 * cellWidth);
  const invLocalSpanZ = 1 / (2 * cellDepth);

  for (let iz = 0; iz < rows; iz++) {
    const v = iz / segsZ;
    const isBorderZ = iz === 0 || iz === rows - 1;
    const fineIz = iz * step;
    const gz = cz * baseRes + fineIz;

    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segsX;
      const isBorder = isBorderZ || ix === 0 || ix === cols - 1;
      const fineIx = ix * step;
      const gx = cx * baseRes + fineIx;
      const idx = iz * cols + ix;
      const h = heights[idx];

      let localX: number;
      let localZ: number;
      let worldX: number;
      let worldZ: number;

      if (useExactLattice) {
        const local = getChunkVertexLocalCoords(fineIx, fineIz, chunkConfig);
        const world = getChunkVertexWorldCoords(
          { cx, cz },
          fineIx,
          fineIz,
          chunkConfig
        );
        localX = local.localX;
        localZ = local.localZ;
        worldX = world.worldX;
        worldZ = world.worldZ;
      } else {
        localX = (u - 0.5) * chunkConfig.chunkWidth;
        localZ = (v - 0.5) * chunkConfig.chunkDepth;
        worldX = cx * chunkConfig.chunkWidth + localX;
        worldZ = cz * chunkConfig.chunkDepth + localZ;
      }

      positions[idx * 3] = localX;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = localZ;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      // Global boundary-continuous vertex normal:
      // - Interior vertices use fast local heightfield neighbors.
      // - Border vertices always evaluate the canonical fine 1-ring global stencil so
      //   adjacent chunks of ANY LOD level receive identical boundary normals!
      let nx: number;
      let nz: number;
      if (!isBorder) {
        const hL = heights[iz * cols + (ix - 1)];
        const hR = heights[iz * cols + (ix + 1)];
        const hD = heights[(iz - 1) * cols + ix];
        const hU = heights[(iz + 1) * cols + ix];
        nx = (hL - hR) * invLocalSpanX;
        nz = (hD - hU) * invLocalSpanZ;
      } else if (step === 1 && useExactLattice) {
        const hL =
          ix > 0
            ? heights[iz * cols + (ix - 1)]
            : evaluateChunkGridHeight(gx - 1, gz, chunkConfig);
        const hR =
          ix < cols - 1
            ? heights[iz * cols + (ix + 1)]
            : evaluateChunkGridHeight(gx + 1, gz, chunkConfig);
        const hD =
          iz > 0
            ? heights[(iz - 1) * cols + ix]
            : evaluateChunkGridHeight(gx, gz - 1, chunkConfig);
        const hU =
          iz < rows - 1
            ? heights[(iz + 1) * cols + ix]
            : evaluateChunkGridHeight(gx, gz + 1, chunkConfig);
        nx = (hL - hR) * invFineSpanX;
        nz = (hD - hU) * invFineSpanZ;
      } else {
        const hL = evaluateChunkGridHeight(gx - 1, gz, chunkConfig);
        const hR = evaluateChunkGridHeight(gx + 1, gz, chunkConfig);
        const hD = evaluateChunkGridHeight(gx, gz - 1, chunkConfig);
        const hU = evaluateChunkGridHeight(gx, gz + 1, chunkConfig);
        nx = (hL - hR) * invFineSpanX;
        nz = (hD - hU) * invFineSpanZ;
      }

      const ny = 1;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const normY = ny / nLen;
      normals[idx * 3] = nx / nLen;
      normals[idx * 3 + 1] = normY;
      normals[idx * 3 + 2] = nz / nLen;

      // Global-range elevation + world-space micro-frost & biome shading
      const normalizedH = (h - minGlobalH) / globalSpan;
      const microVar =
        (smoothValueNoise2D(worldX * 0.19, worldZ * 0.19, tCfg.seed + 1907) -
          0.5) *
        0.14;
      const shadeT = Math.max(0, Math.min(1, normalizedH + microVar));

      let c =
        shadeT < 0.45
          ? lerpColor(COLOR_DEPRESSION, COLOR_MID_ICE, shadeT / 0.45)
          : lerpColor(COLOR_MID_ICE, COLOR_RIDGE_SNOW, (shadeT - 0.45) / 0.55);

      if (tCfg.width >= 100) {
        const biome = classifyNova7Biome(worldX, worldZ, h, normY);
        if (
          biome.biomeId === 'landing_basin' ||
          biome.biomeId === 'outpost_04'
        ) {
          c = lerpColor(c, COLOR_LANDING_REGOLITH, 0.34);
        } else if (biome.biomeId === 'abandoned_hangar') {
          c = lerpColor(c, COLOR_HANGAR_ALLOY, 0.48);
        } else if (biome.biomeId === 'frozen_valley') {
          c = lerpColor(c, COLOR_DEPRESSION, 0.35);
        }
        if (biome.crystalAffinity > 0.05) {
          const streak = Math.max(
            0,
            smoothValueNoise2D(worldX * 0.12, worldZ * 0.12, tCfg.seed + 4411) -
              0.36
          );
          c = lerpColor(
            c,
            COLOR_CRYSTAL_VEIN,
            Math.min(0.65, biome.crystalAffinity * streak * 1.15)
          );
        }
        if (biome.basaltExposure > 0.02) {
          c = lerpColor(
            c,
            COLOR_BASALT_ROCK,
            Math.min(0.85, biome.basaltExposure)
          );
        }
      }

      colors[idx * 3] = c[0];
      colors[idx * 3 + 1] = c[1];
      colors[idx * 3 + 2] = c[2];
    }
  }

  const indices = buildStitchedTerrainIndices(cols, rows, edgeStitch);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}
