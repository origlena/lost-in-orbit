import { CHUNK_HEIGHT, CHUNK_SIZE, VoxelBlockType } from './VoxelTypes';

/**
 * Pure voxel data container for a 16x32x16 chunk column.
 * Stored as a flat Uint8Array for fast cache-friendly meshing, collision queries,
 * and future Phase 1 chunk streaming / multiplayer delta serialization.
 */
export class VoxelChunk {
  public readonly chunkX: number;
  public readonly chunkZ: number;
  public readonly data: Uint8Array;
  public dirty: boolean = true;

  constructor(chunkX: number, chunkZ: number, initialData?: Uint8Array) {
    this.chunkX = chunkX;
    this.chunkZ = chunkZ;
    const expectedLength = CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE;
    if (initialData && initialData.length === expectedLength) {
      this.data = initialData;
    } else {
      this.data = new Uint8Array(expectedLength);
    }
  }

  public static key(chunkX: number, chunkZ: number): string {
    return `${chunkX},${chunkZ}`;
  }

  public getKey(): string {
    return VoxelChunk.key(this.chunkX, this.chunkZ);
  }

  public static isInBounds(lx: number, y: number, lz: number): boolean {
    return (
      lx >= 0 &&
      lx < CHUNK_SIZE &&
      y >= 0 &&
      y < CHUNK_HEIGHT &&
      lz >= 0 &&
      lz < CHUNK_SIZE
    );
  }

  public static getIndex(lx: number, y: number, lz: number): number {
    return y * CHUNK_SIZE * CHUNK_SIZE + lz * CHUNK_SIZE + lx;
  }

  public getBlock(lx: number, y: number, lz: number): VoxelBlockType {
    if (!VoxelChunk.isInBounds(lx, y, lz)) {
      return VoxelBlockType.AIR;
    }
    return this.data[VoxelChunk.getIndex(lx, y, lz)] as VoxelBlockType;
  }

  public setBlock(
    lx: number,
    y: number,
    lz: number,
    type: VoxelBlockType
  ): boolean {
    if (!VoxelChunk.isInBounds(lx, y, lz)) {
      return false;
    }
    const idx = VoxelChunk.getIndex(lx, y, lz);
    if (this.data[idx] === type) {
      return false;
    }
    this.data[idx] = type;
    this.dirty = true;
    return true;
  }

  public countSolidBlocks(): number {
    let count = 0;
    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] !== VoxelBlockType.AIR) {
        count++;
      }
    }
    return count;
  }

  public serialize(): Uint8Array {
    return new Uint8Array(this.data);
  }
}
