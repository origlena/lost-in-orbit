import * as THREE from 'three';
import { TerrainHeightfieldData } from './TerrainGenerator';
import { smoothValueNoise2D } from './TerrainNoise';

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

// Restrained NOVA-7 glacial ice palette (linear RGB values calibrated for ACESFilmicToneMapping)
const COLOR_DEPRESSION: [number, number, number] = [0.16, 0.27, 0.44]; // Cool slate-blue basin
const COLOR_MID_ICE: [number, number, number] = [0.35, 0.50, 0.68]; // Pale glacial blue ice
const COLOR_RIDGE_SNOW: [number, number, number] = [0.58, 0.72, 0.86]; // Pale blue-white snow crust

/**
 * Builds an indexed, seamless, non-voxel THREE.BufferGeometry from deterministic
 * heightfield grid data with normals, valid UVs, procedural ice vertex shading,
 * and computed bounding volumes.
 */
export function buildTerrainGeometry(
  field: TerrainHeightfieldData
): THREE.BufferGeometry {
  const { cols, rows, minX, minZ, cellWidth, cellDepth, heights, config } = field;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const colors = new Float32Array(vertexCount * 3);

  const heightSpan = Math.max(0.01, field.maxHeight - field.minHeight);

  for (let iz = 0; iz < rows; iz++) {
    const v = iz / (rows - 1);
    const wz = minZ + iz * cellDepth;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / (cols - 1);
      const wx = minX + ix * cellWidth;
      const idx = iz * cols + ix;
      const h = heights[idx];

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = wz;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      // Subtle height + micro-frost variation so depressions read deeper and ridges crisp
      const normalizedH = (h - field.minHeight) / heightSpan;
      const microVar =
        (smoothValueNoise2D(wx * 0.19, wz * 0.19, config.seed + 1907) - 0.5) * 0.14;
      const shadeT = Math.max(0, Math.min(1, normalizedH + microVar));

      const c =
        shadeT < 0.45
          ? lerpColor(COLOR_DEPRESSION, COLOR_MID_ICE, shadeT / 0.45)
          : lerpColor(COLOR_MID_ICE, COLOR_RIDGE_SNOW, (shadeT - 0.45) / 0.55);

      colors[idx * 3] = c[0];
      colors[idx * 3 + 1] = c[1];
      colors[idx * 3 + 2] = c[2];
    }
  }

  const quadCount = (cols - 1) * (rows - 1);
  const indexCount = quadCount * 6;
  const indices =
    vertexCount <= 65535
      ? new Uint16Array(indexCount)
      : new Uint32Array(indexCount);

  let ptr = 0;
  for (let iz = 0; iz < rows - 1; iz++) {
    for (let ix = 0; ix < cols - 1; ix++) {
      const a = iz * cols + ix;
      const b = (iz + 1) * cols + ix;
      const c = iz * cols + (ix + 1);
      const d = (iz + 1) * cols + (ix + 1);

      // Consistent CCW winding facing +Y
      indices[ptr++] = a;
      indices[ptr++] = b;
      indices[ptr++] = c;

      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}
