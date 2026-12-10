import { VoxelChunk } from './VoxelChunk';
import {
  chunkKey,
  voxelKey,
  worldToChunkCoord,
  worldToLocalCoord,
} from './VoxelCoordinates';
import { CHUNK_HEIGHT, VoxelBlockType } from './VoxelTypes';

export interface VoxelModificationRecord {
  wx: number;
  wy: number;
  wz: number;
  blockType: VoxelBlockType;
}

/**
 * Sparse session-scoped voxel modification overlay.
 * Stores explicit AIR overrides (mined blocks) and placed blocks keyed by stable integer
 * world coordinates, indexed per chunk for O(modifications-in-chunk) reapplication on reload.
 * Designed as the clean foundation for Phase 4 persistent world saves.
 */
export class VoxelModificationStore {
  private readonly modifications = new Map<string, VoxelModificationRecord>();
  private readonly byChunk = new Map<string, Map<string, VoxelModificationRecord>>();

  public setModification(
    wx: number,
    wy: number,
    wz: number,
    blockType: VoxelBlockType
  ): void {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy < 0 || iy >= CHUNK_HEIGHT) return;

    const vKey = voxelKey(ix, iy, iz);
    const cKey = chunkKey(worldToChunkCoord(ix), worldToChunkCoord(iz));
    const record: VoxelModificationRecord = {
      wx: ix,
      wy: iy,
      wz: iz,
      blockType,
    };

    this.modifications.set(vKey, record);

    let chunkMap = this.byChunk.get(cKey);
    if (!chunkMap) {
      chunkMap = new Map();
      this.byChunk.set(cKey, chunkMap);
    }
    chunkMap.set(vKey, record);
  }

  public getModification(
    wx: number,
    wy: number,
    wz: number
  ): VoxelBlockType | undefined {
    const record = this.modifications.get(voxelKey(wx, wy, wz));
    return record?.blockType;
  }

  public hasModification(wx: number, wy: number, wz: number): boolean {
    return this.modifications.has(voxelKey(wx, wy, wz));
  }

  public getModificationCount(): number {
    return this.modifications.size;
  }

  public getChunkModificationCount(cx: number, cz: number): number {
    return this.byChunk.get(chunkKey(cx, cz))?.size ?? 0;
  }

  /**
   * Reapplies all stored sparse modifications belonging to `chunk` after deterministic generation.
   */
  public applyToChunk(chunk: VoxelChunk): number {
    const chunkMap = this.byChunk.get(chunkKey(chunk.chunkX, chunk.chunkZ));
    if (!chunkMap || chunkMap.size === 0) return 0;

    let applied = 0;
    for (const rec of chunkMap.values()) {
      const lx = worldToLocalCoord(rec.wx);
      const lz = worldToLocalCoord(rec.wz);
      chunk.setBlock(lx, rec.wy, lz, rec.blockType);
      applied++;
    }
    return applied;
  }

  public exportRecords(): VoxelModificationRecord[] {
    return Array.from(this.modifications.values()).map((r) => ({ ...r }));
  }

  public importRecords(records: ReadonlyArray<VoxelModificationRecord>): void {
    this.clear();
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      this.setModification(rec.wx, rec.wy, rec.wz, rec.blockType);
    }
  }

  public clear(): void {
    this.modifications.clear();
    this.byChunk.clear();
  }
}
