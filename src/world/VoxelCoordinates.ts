import { CHUNK_SIZE } from './VoxelTypes';

export interface ChunkCoord {
  x: number;
  z: number;
}

/**
 * Converts a world coordinate (integer or float) to a stable integer chunk coordinate.
 * Correctly handles negative coordinates via Math.floor (e.g. -1 -> chunk -1, -16 -> chunk -1, -17 -> chunk -2).
 */
export function worldToChunkCoord(worldCoord: number): number {
  return Math.floor(Math.floor(worldCoord) / CHUNK_SIZE);
}

/**
 * Converts a world coordinate to a local chunk coordinate in [0, CHUNK_SIZE - 1].
 * Correctly wraps negative coordinates (e.g. -1 -> 15, -16 -> 0).
 */
export function worldToLocalCoord(worldCoord: number): number {
  const w = Math.floor(worldCoord);
  return ((w % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx | 0},${cz | 0}`;
}

export function parseChunkKey(key: string): ChunkCoord {
  const comma = key.indexOf(',');
  return {
    x: Number.parseInt(key.slice(0, comma), 10) || 0,
    z: Number.parseInt(key.slice(comma + 1), 10) || 0,
  };
}

export function voxelKey(wx: number, wy: number, wz: number): string {
  return `${Math.floor(wx)},${Math.floor(wy)},${Math.floor(wz)}`;
}

/**
 * Returns relative [dx, dz] neighbor chunk offsets whose geometry or corner ambient occlusion
 * is affected when modifying a voxel at local coordinates (lx, lz).
 */
export function getAffectedNeighborOffsets(
  lx: number,
  lz: number
): Array<[number, number]> {
  const offsets: Array<[number, number]> = [];
  const onMinX = lx === 0;
  const onMaxX = lx === CHUNK_SIZE - 1;
  const onMinZ = lz === 0;
  const onMaxZ = lz === CHUNK_SIZE - 1;

  if (onMinX) offsets.push([-1, 0]);
  if (onMaxX) offsets.push([1, 0]);
  if (onMinZ) offsets.push([0, -1]);
  if (onMaxZ) offsets.push([0, 1]);

  // Include diagonal corner neighbor so per-vertex voxel ambient occlusion stays seamless
  if (onMinX && onMinZ) offsets.push([-1, -1]);
  if (onMinX && onMaxZ) offsets.push([-1, 1]);
  if (onMaxX && onMinZ) offsets.push([1, -1]);
  if (onMaxX && onMaxZ) offsets.push([1, 1]);

  return offsets;
}
