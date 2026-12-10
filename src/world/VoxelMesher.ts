import * as THREE from 'three';
import { VoxelChunk } from './VoxelChunk';
import {
  ATLAS_TILE_COUNT,
  BLOCK_REGISTRY,
  CHUNK_HEIGHT,
  CHUNK_SIZE,
  isBlockOpaque,
  VoxelBlockType,
} from './VoxelTypes';

export type WorldBlockLookup = (wx: number, wy: number, wz: number) => VoxelBlockType;

export interface ChunkMeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  faceCount: number;
}

interface FaceDef {
  dir: [number, number, number];
  faceKey: 'top' | 'side' | 'bottom';
  shade: number;
  corners: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  /**
   * Tangent axes (uAxis, vAxis) for corner AO sampling in the plane perpendicular to `dir`.
   */
  aoAxes: [[number, number, number], [number, number, number]];
  cornerSigns: [[number, number], [number, number], [number, number], [number, number]];
}

// Counter-clockwise outward-facing quads for each of the 6 voxel faces
const FACES: FaceDef[] = [
  {
    // +Y Top
    dir: [0, 1, 0],
    faceKey: 'top',
    shade: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ],
  },
  {
    // -Y Bottom
    dir: [0, -1, 0],
    faceKey: 'bottom',
    shade: 0.65,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
  {
    // +X East
    dir: [1, 0, 0],
    faceKey: 'side',
    shade: 0.88,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    aoAxes: [
      [0, 1, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, 1],
      [-1, -1],
      [1, -1],
      [1, 1],
    ],
  },
  {
    // -X West
    dir: [-1, 0, 0],
    faceKey: 'side',
    shade: 0.82,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    aoAxes: [
      [0, 1, 0],
      [0, 0, 1],
    ],
    cornerSigns: [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ],
  },
  {
    // +Z South
    dir: [0, 0, 1],
    faceKey: 'side',
    shade: 0.93,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 1, 0],
    ],
    cornerSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
  {
    // -Z North
    dir: [0, 0, -1],
    faceKey: 'side',
    shade: 0.84,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    aoAxes: [
      [1, 0, 0],
      [0, 1, 0],
    ],
    cornerSigns: [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ],
  },
];

const AO_CURVE = [0.58, 0.74, 0.88, 1.0];

function computeVertexAO(side1: boolean, side2: boolean, corner: boolean): number {
  if (side1 && side2) return AO_CURVE[0];
  const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
  return AO_CURVE[3 - occ];
}

/**
 * Pure face-culled voxel mesher with per-vertex ambient occlusion.
 * Emits only visible exterior faces between solid blocks and air.
 */
export function buildChunkMeshBuffers(
  chunk: VoxelChunk,
  getBlockWorld: WorldBlockLookup
): ChunkMeshBuffers {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const originX = chunk.chunkX * CHUNK_SIZE;
  const originZ = chunk.chunkZ * CHUNK_SIZE;
  const tileWidth = 1 / ATLAS_TILE_COUNT;
  const uvPad = 0.002;
  let faceCount = 0;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const block = chunk.getBlock(lx, y, lz);
        if (block === VoxelBlockType.AIR) continue;

        const def = BLOCK_REGISTRY[block];
        const wx = originX + lx;
        const wz = originZ + lz;

        for (let f = 0; f < FACES.length; f++) {
          const face = FACES[f];
          const [dx, dy, dz] = face.dir;
          const neighbor = getBlockWorld(wx + dx, y + dy, wz + dz);

          // Skip face if occluded by an opaque neighbor
          if (isBlockOpaque(neighbor)) continue;

          // Skip bottom face of bedrock layer y=0
          if (y === 0 && dy === -1) continue;

          const tileIndex = def.tiles[face.faceKey];
          const u0 = tileIndex * tileWidth + uvPad;
          const u1 = (tileIndex + 1) * tileWidth - uvPad;
          const v0 = uvPad;
          const v1 = 1 - uvPad;

          const baseVertex = positions.length / 3;
          const [uAxis, vAxis] = face.aoAxes;
          const aos: [number, number, number, number] = [1, 1, 1, 1];

          for (let c = 0; c < 4; c++) {
            const [cx, cy, cz] = face.corners[c];
            positions.push(lx + cx, y + cy, lz + cz);
            normals.push(dx, dy, dz);

            const [su, sv] = face.cornerSigns[c];
            const s1 = isBlockOpaque(
              getBlockWorld(
                wx + dx + uAxis[0] * su,
                y + dy + uAxis[1] * su,
                wz + dz + uAxis[2] * su
              )
            );
            const s2 = isBlockOpaque(
              getBlockWorld(
                wx + dx + vAxis[0] * sv,
                y + dy + vAxis[1] * sv,
                wz + dz + vAxis[2] * sv
              )
            );
            const cr = isBlockOpaque(
              getBlockWorld(
                wx + dx + uAxis[0] * su + vAxis[0] * sv,
                y + dy + uAxis[1] * su + vAxis[1] * sv,
                wz + dz + uAxis[2] * su + vAxis[2] * sv
              )
            );
            const ao = computeVertexAO(s1, s2, cr);
            aos[c] = ao;
            const shade = face.shade * ao;
            colors.push(shade, shade, shade);
          }

          uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);

          // Flip quad diagonal when needed for smooth AO interpolation
          if (aos[0] + aos[2] > aos[1] + aos[3]) {
            indices.push(
              baseVertex,
              baseVertex + 1,
              baseVertex + 2,
              baseVertex,
              baseVertex + 2,
              baseVertex + 3
            );
          } else {
            indices.push(
              baseVertex + 1,
              baseVertex + 2,
              baseVertex + 3,
              baseVertex + 1,
              baseVertex + 3,
              baseVertex
            );
          }

          faceCount++;
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
    faceCount,
  };
}

export function createChunkGeometry(buffers: ChunkMeshBuffers): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(buffers.uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
