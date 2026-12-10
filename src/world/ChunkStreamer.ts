import { Vec3 } from '../engine/types';
import { PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../player/VoxelPhysics';
import { StaticBoxCollider } from './LandingPodProp';
import { VoxelChunk } from './VoxelChunk';
import {
  ChunkCoord,
  chunkKey,
  getAffectedNeighborOffsets,
  worldToChunkCoord,
  worldToLocalCoord,
} from './VoxelCoordinates';
import { WorldEventBus } from './WorldEvents';
import { VoxelModificationStore } from './VoxelModificationStore';
import { MAX_INTERACTION_DISTANCE, VoxelTargetHit } from './VoxelRaycast';
import {
  BLOCK_REGISTRY,
  CHUNK_HEIGHT,
  CHUNK_SIZE,
  isBlockSolid,
  VoxelBlockType,
} from './VoxelTypes';
import { WorldGenerator } from './WorldGenerator';

export interface ChunkStreamingConfig {
  /** Horizontal chunk radius to keep loaded around player (default: 2 -> 5x5 chunks). */
  loadRadius: number;
  /** Horizontal chunk radius beyond which chunks unload (default: loadRadius + 1). */
  unloadRadius: number;
  /** Maximum new chunks generated per simulation frame. */
  maxChunksGeneratedPerFrame: number;
}

export const DEFAULT_STREAMING_CONFIG: ChunkStreamingConfig = {
  loadRadius: 2,
  unloadRadius: 3,
  maxChunksGeneratedPerFrame: 2,
};

export interface VoxelActionResult {
  ok: boolean;
  reason?: string;
  affectedChunks: string[];
  blockType?: VoxelBlockType;
  worldPosition?: Vec3;
}

export interface ChunkStreamStepResult {
  loadedKeys: string[];
  unloadedKeys: string[];
  dirtyMeshKeys: string[];
  pendingCount: number;
}

function boxesOverlap(
  aMinX: number,
  aMaxX: number,
  aMinY: number,
  aMaxY: number,
  aMinZ: number,
  aMaxZ: number,
  bMinX: number,
  bMaxX: number,
  bMinY: number,
  bMaxY: number,
  bMinZ: number,
  bMaxZ: number
): boolean {
  return (
    aMaxX > bMinX &&
    aMinX < bMaxX &&
    aMaxY > bMinY &&
    aMinY < bMaxY &&
    aMaxZ > bMinZ &&
    aMinZ < bMaxZ
  );
}

/**
 * Pure chunk streaming, voxel data query, mining, and building coordinator.
 * Decoupled from Three.js rendering so chunk streaming, cross-chunk neighbor invalidation,
 * modification persistence, and collision safety are directly unit-testable.
 */
export class ChunkStreamer {
  public readonly generator: WorldGenerator;
  public readonly modifications: VoxelModificationStore;
  public readonly events: WorldEventBus;
  public readonly config: ChunkStreamingConfig;

  private readonly chunks = new Map<string, VoxelChunk>();
  private readonly pendingQueue: Array<{ cx: number; cz: number; distSq: number }> = [];
  private readonly pendingKeys = new Set<string>();
  private readonly protectedColliders: StaticBoxCollider[] = [];
  private lastCenterChunk: ChunkCoord = { x: 0, z: 0 };
  private totalGeneratedCount = 0;

  constructor(
    generator: WorldGenerator,
    modifications: VoxelModificationStore,
    events: WorldEventBus,
    config: Partial<ChunkStreamingConfig> = {}
  ) {
    this.generator = generator;
    this.modifications = modifications;
    this.events = events;
    const loadRadius = config.loadRadius ?? DEFAULT_STREAMING_CONFIG.loadRadius;
    this.config = {
      loadRadius,
      unloadRadius: config.unloadRadius ?? loadRadius + 1,
      maxChunksGeneratedPerFrame:
        config.maxChunksGeneratedPerFrame ??
        DEFAULT_STREAMING_CONFIG.maxChunksGeneratedPerFrame,
    };
  }

  public setProtectedColliders(colliders: StaticBoxCollider[]): void {
    this.protectedColliders.length = 0;
    this.protectedColliders.push(...colliders);
  }

  public getProtectedColliders(): StaticBoxCollider[] {
    return this.protectedColliders;
  }

  public getChunk(cx: number, cz: number): VoxelChunk | undefined {
    return this.chunks.get(chunkKey(cx, cz));
  }

  public getChunkByKey(key: string): VoxelChunk | undefined {
    return this.chunks.get(key);
  }

  public isChunkLoaded(cx: number, cz: number): boolean {
    return this.chunks.has(chunkKey(cx, cz));
  }

  public getLoadedChunks(): IterableIterator<VoxelChunk> {
    return this.chunks.values();
  }

  public getLoadedChunkCount(): number {
    return this.chunks.size;
  }

  public getPendingCount(): number {
    return this.pendingQueue.length;
  }

  public getTotalGeneratedCount(): number {
    return this.totalGeneratedCount;
  }

  public getCenterChunk(): ChunkCoord {
    return this.lastCenterChunk;
  }

  /**
   * Synchronously generates the initial chunk neighborhood around (centerX, centerZ)
   * during the LOADING state so the player spawns immediately on grounded terrain.
   */
  public preloadAround(worldX: number, worldZ: number): string[] {
    const centerCX = worldToChunkCoord(worldX);
    const centerCZ = worldToChunkCoord(worldZ);
    this.lastCenterChunk = { x: centerCX, z: centerCZ };

    const loaded: string[] = [];
    const r = this.config.loadRadius;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = centerCX + dx;
        const cz = centerCZ + dz;
        const key = chunkKey(cx, cz);
        if (!this.chunks.has(key)) {
          this.loadSingleChunk(cx, cz);
          loaded.push(key);
        }
      }
    }
    return loaded;
  }

  /**
   * Updates chunk streaming queues around player position and processes up to
   * `maxChunksGeneratedPerFrame` chunks per frame. Unloads chunks outside `unloadRadius`.
   */
  public updateStreaming(worldX: number, worldZ: number): ChunkStreamStepResult {
    const centerCX = worldToChunkCoord(worldX);
    const centerCZ = worldToChunkCoord(worldZ);
    this.lastCenterChunk = { x: centerCX, z: centerCZ };

    const r = this.config.loadRadius;
    const unloadR = this.config.unloadRadius;

    // 1. Enqueue missing chunks within loadRadius without duplicating already loaded/queued chunks
    let queueChanged = false;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = centerCX + dx;
        const cz = centerCZ + dz;
        const key = chunkKey(cx, cz);
        if (!this.chunks.has(key) && !this.pendingKeys.has(key)) {
          this.pendingKeys.add(key);
          this.pendingQueue.push({ cx, cz, distSq: dx * dx + dz * dz });
          queueChanged = true;
        }
      }
    }

    // Prune stale queued entries if player moved far away before they were generated
    if (this.pendingQueue.length > 0) {
      for (let i = this.pendingQueue.length - 1; i >= 0; i--) {
        const item = this.pendingQueue[i];
        const adx = Math.abs(item.cx - centerCX);
        const adz = Math.abs(item.cz - centerCZ);
        if (adx > unloadR || adz > unloadR) {
          this.pendingKeys.delete(chunkKey(item.cx, item.cz));
          this.pendingQueue.splice(i, 1);
        } else {
          item.distSq = adx * adx + adz * adz;
        }
      }
      if (queueChanged) {
        this.pendingQueue.sort((a, b) => a.distSq - b.distSq);
      }
    }

    // 2. Generate up to budget chunks nearest to the player
    const loadedKeys: string[] = [];
    const dirtySet = new Set<string>();
    const budget = Math.max(1, this.config.maxChunksGeneratedPerFrame);

    for (let i = 0; i < budget && this.pendingQueue.length > 0; i++) {
      const next = this.pendingQueue.shift()!;
      const key = chunkKey(next.cx, next.cz);
      this.pendingKeys.delete(key);
      if (this.chunks.has(key)) continue;

      this.loadSingleChunk(next.cx, next.cz);
      loadedKeys.push(key);
      dirtySet.add(key);

      // Re-mesh loaded cardinal neighbors so seam faces between old and newly streamed chunks cull cleanly
      const cardinal: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [ox, oz] of cardinal) {
        const nKey = chunkKey(next.cx + ox, next.cz + oz);
        const neighbor = this.chunks.get(nKey);
        if (neighbor) {
          neighbor.dirty = true;
          dirtySet.add(nKey);
        }
      }
    }

    // 3. Unload chunks strictly beyond unloadRadius (Chebyshev distance)
    const unloadedKeys: string[] = [];
    for (const [key, chunk] of this.chunks.entries()) {
      const adx = Math.abs(chunk.chunkX - centerCX);
      const adz = Math.abs(chunk.chunkZ - centerCZ);
      if (adx > unloadR || adz > unloadR) {
        this.chunks.delete(key);
        unloadedKeys.push(key);
      }
    }

    return {
      loadedKeys,
      unloadedKeys,
      dirtyMeshKeys: Array.from(dirtySet),
      pendingCount: this.pendingQueue.length,
    };
  }

  private loadSingleChunk(cx: number, cz: number): VoxelChunk {
    const chunk = this.generator.generateChunk(cx, cz);
    this.modifications.applyToChunk(chunk);
    chunk.dirty = true;
    this.chunks.set(chunkKey(cx, cz), chunk);
    this.totalGeneratedCount++;
    return chunk;
  }

  public getBlock(wx: number, wy: number, wz: number): VoxelBlockType {
    const by = Math.floor(wy);
    if (by < 0 || by >= CHUNK_HEIGHT) return VoxelBlockType.AIR;
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    const chunk = this.chunks.get(
      chunkKey(worldToChunkCoord(bx), worldToChunkCoord(bz))
    );
    if (!chunk) return VoxelBlockType.AIR;
    return chunk.getBlock(worldToLocalCoord(bx), by, worldToLocalCoord(bz));
  }

  public isSolidAt(bx: number, by: number, bz: number): boolean {
    return isBlockSolid(this.getBlock(bx, by, bz));
  }

  public getSurfaceY(wx: number, wz: number): number {
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
      if (this.isSolidAt(bx, y, bz)) {
        return y + 1;
      }
    }
    return 1;
  }

  /**
   * Computes dynamic playable bounds strictly inside currently loaded chunks
   * so the player can explore infinitely as chunks stream while never stepping into unloaded void.
   */
  public getLoadedWorldBounds(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    const r = this.config.loadRadius;
    const cx = this.lastCenterChunk.x;
    const cz = this.lastCenterChunk.z;

    let minChunkX = cx;
    let maxChunkX = cx;
    let minChunkZ = cz;
    let maxChunkZ = cz;

    while (minChunkX > cx - r && this.isChunkLoaded(minChunkX - 1, cz)) {
      minChunkX--;
    }
    while (maxChunkX < cx + r && this.isChunkLoaded(maxChunkX + 1, cz)) {
      maxChunkX++;
    }
    while (minChunkZ > cz - r && this.isChunkLoaded(cx, minChunkZ - 1)) {
      minChunkZ--;
    }
    while (maxChunkZ < cz + r && this.isChunkLoaded(cx, maxChunkZ + 1)) {
      maxChunkZ++;
    }

    const pad = 1.2;
    return {
      minX: minChunkX * CHUNK_SIZE + pad,
      maxX: (maxChunkX + 1) * CHUNK_SIZE - pad,
      minZ: minChunkZ * CHUNK_SIZE + pad,
      maxZ: (maxChunkZ + 1) * CHUNK_SIZE - pad,
    };
  }

  /**
   * Returns true if a voxel overlaps or directly underpins a protected spacecraft/landmark collider.
   */
  public isProtectedVoxel(wx: number, wy: number, wz: number): boolean {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy <= 0) return true;

    for (let i = 0; i < this.protectedColliders.length; i++) {
      const c = this.protectedColliders[i];
      // Protect blocks intersecting the spacecraft hull and the immediate pad block directly beneath it
      if (
        boxesOverlap(
          ix,
          ix + 1,
          iy,
          iy + 1,
          iz,
          iz + 1,
          c.minX - 0.15,
          c.maxX + 0.15,
          c.minY - 1.05,
          c.maxY,
          c.minZ - 0.15,
          c.maxZ + 0.15
        )
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Checks whether placing or mining a block at (vx, vy, vz) intersects the player's collision AABB.
   */
  public overlapsPlayer(
    vx: number,
    vy: number,
    vz: number,
    playerPos: Vec3
  ): boolean {
    const eps = 0.001;
    return boxesOverlap(
      vx,
      vx + 1,
      vy,
      vy + 1,
      vz,
      vz + 1,
      playerPos.x - PLAYER_HALF_WIDTH + eps,
      playerPos.x + PLAYER_HALF_WIDTH - eps,
      playerPos.y + eps,
      playerPos.y + PLAYER_HEIGHT - eps,
      playerPos.z - PLAYER_HALF_WIDTH + eps,
      playerPos.z + PLAYER_HALF_WIDTH - eps
    );
  }

  /**
   * Direct validated voxel mutation updating VoxelChunk, VoxelModificationStore,
   * and marking the chunk plus all affected boundary neighbor chunks dirty.
   */
  public setVoxel(
    wx: number,
    wy: number,
    wz: number,
    blockType: VoxelBlockType
  ): string[] {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy < 0 || iy >= CHUNK_HEIGHT) return [];

    const cx = worldToChunkCoord(ix);
    const cz = worldToChunkCoord(iz);
    const key = chunkKey(cx, cz);
    const chunk = this.chunks.get(key);
    if (!chunk) return [];

    const lx = worldToLocalCoord(ix);
    const lz = worldToLocalCoord(iz);
    const changed = chunk.setBlock(lx, iy, lz, blockType);
    if (!changed) return [];

    this.modifications.setModification(ix, iy, iz, blockType);

    const affected: string[] = [key];
    const neighborOffsets = getAffectedNeighborOffsets(lx, lz);
    for (let i = 0; i < neighborOffsets.length; i++) {
      const [ox, oz] = neighborOffsets[i];
      const nKey = chunkKey(cx + ox, cz + oz);
      const neighbor = this.chunks.get(nKey);
      if (neighbor) {
        neighbor.dirty = true;
        affected.push(nKey);
      }
    }

    return affected;
  }

  /**
   * Validates and executes block mining, modifying underlying voxel data, updating the
   * sparse modification overlay, marking affected chunk meshes dirty, and emitting BlockMined.
   */
  public mineTarget(
    target: VoxelTargetHit | null,
    playerPos: Vec3,
    maxDistance = MAX_INTERACTION_DISTANCE
  ): VoxelActionResult {
    if (!target) {
      return { ok: false, reason: 'No block targeted', affectedChunks: [] };
    }
    if (target.distance > maxDistance) {
      return { ok: false, reason: 'Target out of range', affectedChunks: [] };
    }

    const { x: wx, y: wy, z: wz } = target.voxelPos;
    const cx = worldToChunkCoord(wx);
    const cz = worldToChunkCoord(wz);
    if (!this.isChunkLoaded(cx, cz)) {
      return { ok: false, reason: 'Chunk not loaded', affectedChunks: [] };
    }

    const existing = this.getBlock(wx, wy, wz);
    if (!isBlockSolid(existing)) {
      return { ok: false, reason: 'Target block is empty', affectedChunks: [] };
    }

    if (this.isProtectedVoxel(wx, wy, wz)) {
      return {
        ok: false,
        reason: wy <= 0 ? 'Bedrock cannot be mined' : 'Protected spacecraft structure',
        affectedChunks: [],
      };
    }

    if (this.overlapsPlayer(wx, wy, wz, playerPos)) {
      return {
        ok: false,
        reason: 'Unsafe player overlap',
        affectedChunks: [],
      };
    }

    const affectedChunks = this.setVoxel(wx, wy, wz, VoxelBlockType.AIR);
    if (affectedChunks.length === 0) {
      return { ok: false, reason: 'Unable to modify voxel', affectedChunks: [] };
    }

    this.events.emitBlockMined({
      blockType: existing,
      blockName: BLOCK_REGISTRY[existing]?.name ?? 'Block',
      worldPosition: { x: wx, y: wy, z: wz },
      chunkCoordinate: { x: cx, z: cz },
      timestamp: Date.now(),
    });

    return {
      ok: true,
      affectedChunks,
      blockType: existing,
      worldPosition: { x: wx, y: wy, z: wz },
    };
  }

  /**
   * Validates and executes adjacent block placement, rejecting occupied voxels,
   * unloaded chunks, out-of-range targets, player AABB overlap, and protected structures.
   */
  public placeBlockAtTarget(
    target: VoxelTargetHit | null,
    blockType: VoxelBlockType,
    playerPos: Vec3,
    maxDistance = MAX_INTERACTION_DISTANCE
  ): VoxelActionResult {
    if (!target) {
      return { ok: false, reason: 'No surface targeted', affectedChunks: [] };
    }
    if (!isBlockSolid(blockType)) {
      return { ok: false, reason: 'Invalid block type', affectedChunks: [] };
    }
    if (target.distance > maxDistance) {
      return { ok: false, reason: 'Target out of range', affectedChunks: [] };
    }

    const { x: wx, y: wy, z: wz } = target.placePos;
    if (wy <= 0 || wy >= CHUNK_HEIGHT) {
      return {
        ok: false,
        reason: 'Outside vertical build limits',
        affectedChunks: [],
      };
    }

    const cx = worldToChunkCoord(wx);
    const cz = worldToChunkCoord(wz);
    if (!this.isChunkLoaded(cx, cz)) {
      return { ok: false, reason: 'Destination chunk not loaded', affectedChunks: [] };
    }

    if (isBlockSolid(this.getBlock(wx, wy, wz))) {
      return { ok: false, reason: 'Destination occupied', affectedChunks: [] };
    }

    if (this.overlapsPlayer(wx, wy, wz, playerPos)) {
      return { ok: false, reason: 'Blocked by astronaut', affectedChunks: [] };
    }

    if (this.isProtectedVoxel(wx, wy, wz)) {
      return {
        ok: false,
        reason: 'Protected spacecraft zone',
        affectedChunks: [],
      };
    }

    const affectedChunks = this.setVoxel(wx, wy, wz, blockType);
    if (affectedChunks.length === 0) {
      return { ok: false, reason: 'Unable to place voxel', affectedChunks: [] };
    }

    this.events.emitBlockPlaced({
      blockType,
      blockName: BLOCK_REGISTRY[blockType]?.name ?? 'Block',
      worldPosition: { x: wx, y: wy, z: wz },
      chunkCoordinate: { x: cx, z: cz },
      timestamp: Date.now(),
    });

    return {
      ok: true,
      affectedChunks,
      blockType,
      worldPosition: { x: wx, y: wy, z: wz },
    };
  }

  public clear(): void {
    this.chunks.clear();
    this.pendingQueue.length = 0;
    this.pendingKeys.clear();
  }
}
