import * as THREE from 'three';
import {
  sampleTerrainSurface,
  TerrainSurfaceQueryResult,
} from '../TerrainGenerator';
import { createIcyTerrainMaterial } from '../TerrainMaterial';
import {
  getChunkBounds,
  getChunkCenterWorld,
  getTerrainChunkKey,
  normalizeTerrainChunkConfig,
  worldToChunkCoord,
} from './TerrainChunkConfig';
import {
  generateTerrainChunkHeightfieldForLOD,
  sampleAuthoritativeGlobalSurface,
} from './TerrainChunkGenerator';
import {
  buildTerrainChunkGeometry,
  updateTerrainChunkEdgeStitch,
} from './TerrainChunkGeometry';
import {
  TerrainChunkConfig,
  TerrainChunkConfigInput,
  TerrainChunkCoord,
  TerrainChunkData,
  TerrainDebugChunkEntry,
  TerrainDebugChunksInfo,
} from './TerrainChunkTypes';
import {
  computeChunkEdgeStitch,
  edgeStitchEquals,
  getChunkChebyshevDistance,
  selectChunkLOD,
  shouldUnloadChunk,
} from './TerrainLODSelector';
import {
  normalizeTerrainStreamingConfig,
  TerrainChunkLifecycleState,
  TerrainLODLevel,
  TerrainStreamingConfig,
  TerrainStreamingConfigInput,
} from './TerrainStreamingConfig';
import {
  computeStreamingJobPriority,
  StreamingPriorityContext,
  TerrainStreamingJob,
  TerrainStreamingScheduler,
} from './TerrainStreamingScheduler';
import {
  estimateGeometryMemoryBytes,
  getLODColorHex,
  StreamingTimingTracker,
  TerrainStreamingStats,
} from './TerrainStreamingStats';

export interface TerrainChunkManagerOptions {
  chunkConfig?: TerrainChunkConfigInput;
  streamingConfig?: TerrainStreamingConfigInput;
  enableShadows?: boolean;
  debugChunks?: boolean;
  debugLOD?: boolean;
  debugStreaming?: boolean;
  /** Optional test hook to inject deterministic chunk build failure for retry validation. */
  onBeforeBuildChunk?: (coord: TerrainChunkCoord, lod: TerrainLODLevel) => void;
}

export interface TerrainStreamingUpdateOptions {
  cameraForwardX?: number;
  cameraForwardZ?: number;
  velocityX?: number;
  velocityZ?: number;
  /** Optional explicit per-call build budget override (defaults to streamingConfig.maxChunkBuildsPerFrame). */
  maxBuildsOverride?: number;
}

function nowMs(): number {
  if (
    typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
  ) {
    return performance.now();
  }
  return Date.now();
}

/**
 * Dynamic terrain streaming & LOD chunk manager (Stage 2.0B.3.2).
 *
 * - Preserves synchronous initial 3x3 HIGH-LOD spawn coverage and backward-compatible
 *   Stage 2.0B.3.1 bounds before streaming begins.
 * - Streams chunks dynamically around the player in positive and negative X/Z coordinates.
 * - Manages deterministic 3-level LOD (HIGH / MEDIUM / LOW) with hysteresis deadband
 *   and zero-T-junction cardinal edge stitching.
 * - Guarantees LOD-independent authoritative surface sampling for physics.
 * - Enforces bounded per-frame build budgets, maxActiveChunks cap, safe physics-section
 *   deferred disposal, and single shared terrain material lifetime.
 */
export class TerrainChunkManager {
  public readonly config: TerrainChunkConfig;
  public readonly streamingConfig: TerrainStreamingConfig;
  public readonly group: THREE.Group;

  private readonly enableShadows: boolean;
  private readonly onBeforeBuildChunk?: (
    coord: TerrainChunkCoord,
    lod: TerrainLODLevel
  ) => void;

  private readonly chunks = new Map<string, TerrainChunkData>();
  private readonly orderedChunks: TerrainChunkData[] = [];
  private readonly scheduler: TerrainStreamingScheduler;
  private readonly timingTracker = new StreamingTimingTracker(64);
  private sharedMaterial: THREE.MeshStandardMaterial | null = null;

  private debugEnabled: boolean;
  private debugLODEnabled: boolean;
  private debugStreamingEnabled: boolean;
  private debugGroup: THREE.Group | null = null;
  private debugDirty = false;
  private readonly debugDisposables: Array<{ dispose: () => void }> = [];

  private worldMinX: number;
  private worldMaxX: number;
  private worldMinZ: number;
  private worldMaxZ: number;

  private streamingActive = false;
  private lastPlayerChunk: TerrainChunkCoord = { cx: 0, cz: 0 };
  private lastPlayerPosX = 0;
  private lastPlayerPosZ = 0;
  private hasLastPlayerPos = false;
  private inferredVelX = 0;
  private inferredVelZ = 0;

  // Physics critical-section deferral guard for safe disposal
  private physicsCriticalSectionDepth = 0;
  private readonly deferredUnloadKeys = new Set<string>();

  // Telemetry counters
  private totalGeneratedChunks = 0;
  private totalUnloadedChunks = 0;
  private totalLODTransitions = 0;
  private totalEdgeRestitches = 0;
  private estimatedGeometryMemoryBytes = 0;

  private initialized = false;
  private disposed = false;

  constructor(options: TerrainChunkManagerOptions = {}) {
    this.config = normalizeTerrainChunkConfig(options.chunkConfig);
    this.streamingConfig = normalizeTerrainStreamingConfig(
      options.streamingConfig
    );
    this.enableShadows = options.enableShadows ?? false;
    this.onBeforeBuildChunk = options.onBeforeBuildChunk;
    this.debugEnabled = Boolean(options.debugChunks);
    this.debugLODEnabled = Boolean(options.debugLOD);
    this.debugStreamingEnabled = Boolean(options.debugStreaming);

    this.scheduler = new TerrainStreamingScheduler(this.streamingConfig);

    this.group = new THREE.Group();
    this.group.name = 'nova7_terrain_chunks';

    const r = this.config.gridRadius;
    this.worldMinX = (-r - 0.5) * this.config.chunkWidth;
    this.worldMaxX = (r + 0.5) * this.config.chunkWidth;
    this.worldMinZ = (-r - 0.5) * this.config.chunkDepth;
    this.worldMaxZ = (r + 0.5) * this.config.chunkDepth;
  }

  public get isDisposed(): boolean {
    return this.disposed;
  }

  public get isInitialized(): boolean {
    return this.initialized;
  }

  public get isStreamingActive(): boolean {
    return this.streamingActive;
  }

  public getSharedMaterial(): THREE.MeshStandardMaterial | null {
    return this.sharedMaterial;
  }

  public getChunkCount(): number {
    return this.chunks.size;
  }

  public getLifecycleState(cx: number, cz: number): TerrainChunkLifecycleState {
    return this.scheduler.getLifecycleState(getTerrainChunkKey(cx, cz));
  }

  public getWorldBounds(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    return {
      minX: this.worldMinX,
      maxX: this.worldMaxX,
      minZ: this.worldMinZ,
      maxZ: this.worldMaxZ,
    };
  }

  public getPlayableBounds(margin = 2): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    if (this.streamingActive) {
      // Dynamic streaming mode supports continuous exploration across unbounded terrain
      const span = 100_000;
      return {
        minX: -span,
        maxX: span,
        minZ: -span,
        maxZ: span,
      };
    }
    const safeMargin = Math.max(0, margin);
    return {
      minX: this.worldMinX + safeMargin,
      maxX: this.worldMaxX - safeMargin,
      minZ: this.worldMinZ + safeMargin,
      maxZ: this.worldMaxZ - safeMargin,
    };
  }

  public isInBounds(worldX: number, worldZ: number): boolean {
    if (
      this.disposed ||
      !this.initialized ||
      !Number.isFinite(worldX) ||
      !Number.isFinite(worldZ)
    ) {
      return false;
    }
    if (this.streamingActive) {
      return true;
    }
    return (
      worldX >= this.worldMinX &&
      worldX <= this.worldMaxX &&
      worldZ >= this.worldMinZ &&
      worldZ <= this.worldMaxZ
    );
  }

  public getChunk(cx: number, cz: number): TerrainChunkData | null {
    return this.chunks.get(getTerrainChunkKey(cx, cz)) ?? null;
  }

  public getChunks(): ReadonlyArray<TerrainChunkData> {
    return this.orderedChunks;
  }

  /**
   * Synchronously generates the initial (2*gridRadius+1)^2 HIGH-LOD terrain chunk grid
   * around spawn (0, 0) and attaches all meshes to `this.group`. Idempotent.
   */
  public initialize(parent?: THREE.Object3D): void {
    if (this.disposed) {
      throw new Error('Cannot initialize a disposed TerrainChunkManager.');
    }
    if (parent && this.group.parent !== parent) {
      parent.add(this.group);
    }
    if (this.initialized) return;

    this.sharedMaterial = createIcyTerrainMaterial();
    const r = this.config.gridRadius;

    for (let cz = -r; cz <= r; cz++) {
      for (let cx = -r; cx <= r; cx++) {
        this.buildAndActivateChunk({ cx, cz }, TerrainLODLevel.HIGH, false);
      }
    }

    this.recomputeActiveWorldBounds();
    this.initialized = true;
    if (this.isAnyDebugVisualEnabled()) {
      this.rebuildDebugHelpers();
    }
  }

  /**
   * Synchronously guarantees the 3x3 HIGH-LOD neighborhood around `(worldX, worldZ)`
   * is immediately active (used when restoring a far save or teleporting).
   */
  public ensureNeighborhoodLoaded(
    worldX: number,
    worldZ: number,
    radius = this.streamingConfig.highDetailRadius
  ): void {
    if (this.disposed || !this.initialized) return;
    if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) return;

    this.streamingActive = true;
    const center = worldToChunkCoord(worldX, worldZ, this.config);
    const safeR = Math.max(0, Math.min(2, Math.floor(radius)));

    for (let dz = -safeR; dz <= safeR; dz++) {
      for (let dx = -safeR; dx <= safeR; dx++) {
        const cx = center.cx + dx;
        const cz = center.cz + dz;
        const existing = this.getChunk(cx, cz);
        if (!existing || existing.lod !== TerrainLODLevel.HIGH) {
          this.buildAndActivateChunk(
            { cx, cz },
            TerrainLODLevel.HIGH,
            Boolean(existing)
          );
        }
      }
    }
    this.recomputeActiveWorldBounds();
    if (this.isAnyDebugVisualEnabled()) {
      this.rebuildDebugHelpers();
    }
  }

  /**
   * Marks the start of a physics step so chunks cannot be disposed mid-collision query.
   */
  public beginPhysicsCriticalSection(): void {
    this.physicsCriticalSectionDepth++;
  }

  /**
   * Ends a physics critical section and flushes any chunk unloads deferred during physics.
   */
  public endPhysicsCriticalSection(): void {
    if (this.physicsCriticalSectionDepth > 0) {
      this.physicsCriticalSectionDepth--;
    }
    if (
      this.physicsCriticalSectionDepth === 0 &&
      this.deferredUnloadKeys.size > 0
    ) {
      this.flushDeferredUnloads();
    }
  }

  /**
   * Per-frame player-centered dynamic terrain streaming, LOD selection, edge stitching,
   * bounded chunk generation, and safe unloading.
   */
  public updateStreaming(
    playerPosition: { x: number; y?: number; z: number },
    dt = 1 / 60,
    options: TerrainStreamingUpdateOptions = {}
  ): void {
    if (this.disposed || !this.initialized) return;
    if (
      !Number.isFinite(playerPosition.x) ||
      !Number.isFinite(playerPosition.z)
    ) {
      return;
    }

    this.streamingActive = true;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
    this.scheduler.advanceTime(safeDt);

    const px = playerPosition.x;
    const pz = playerPosition.z;

    if (options.velocityX !== undefined && options.velocityZ !== undefined) {
      this.inferredVelX = options.velocityX;
      this.inferredVelZ = options.velocityZ;
    } else if (this.hasLastPlayerPos) {
      const dx = px - this.lastPlayerPosX;
      const dz = pz - this.lastPlayerPosZ;
      const vx = dx / safeDt;
      const vz = dz / safeDt;
      // Exponential smoothing prevents frame-step jitter in velocity bias
      this.inferredVelX = this.inferredVelX * 0.7 + vx * 0.3;
      this.inferredVelZ = this.inferredVelZ * 0.7 + vz * 0.3;
    }
    this.lastPlayerPosX = px;
    this.lastPlayerPosZ = pz;
    this.hasLastPlayerPos = true;

    const playerChunk = worldToChunkCoord(px, pz, this.config);
    this.lastPlayerChunk = playerChunk;

    const priorityCtx: StreamingPriorityContext = {
      playerChunk,
      playerWorldX: px,
      playerWorldZ: pz,
      velocityX: this.inferredVelX,
      velocityZ: this.inferredVelZ,
      cameraForwardX: options.cameraForwardX ?? 0,
      cameraForwardZ: options.cameraForwardZ ?? 0,
      chunkWidth: this.config.chunkWidth,
      chunkDepth: this.config.chunkDepth,
    };

    const loadR = this.streamingConfig.lowDetailRadius;
    const desiredKeys = new Set<string>();

    // 1. Evaluate desired chunks within lowDetailRadius and enqueue missing or LOD-changed chunks
    for (let dz = -loadR; dz <= loadR; dz++) {
      for (let dx = -loadR; dx <= loadR; dx++) {
        const coord: TerrainChunkCoord = {
          cx: playerChunk.cx + dx,
          cz: playerChunk.cz + dz,
        };
        const key = getTerrainChunkKey(coord.cx, coord.cz);
        desiredKeys.add(key);

        // If previously marked for deferred unload, rescue it back to ACTIVE
        if (this.deferredUnloadKeys.has(key) && this.chunks.has(key)) {
          this.deferredUnloadKeys.delete(key);
          const rescued = this.chunks.get(key)!;
          rescued.lifecycleState = 'ACTIVE';
          this.scheduler.markActive(key);
        }

        const existing = this.chunks.get(key) ?? null;
        const targetLOD = selectChunkLOD(
          coord,
          playerChunk,
          px,
          pz,
          this.config,
          this.streamingConfig,
          existing ? existing.lod : null
        );

        if (!existing || existing.lod !== targetLOD) {
          const priority = computeStreamingJobPriority(
            coord,
            targetLOD,
            false,
            priorityCtx
          );
          this.scheduler.enqueue(coord, targetLOD, priority, {
            urgent: false,
            isLODTransition: existing !== null,
          });
        } else if (this.scheduler.isQueued(key)) {
          // Existing chunk already matches target LOD; cancel stale transition job
          this.scheduler.cancelJob(key, true);
          existing.lifecycleState = 'ACTIVE';
        }
      }
    }

    // 2. Prune out-of-range queued jobs and update priorities of remaining queued jobs
    this.scheduler.reprioritizeAndPrune(priorityCtx, desiredKeys, (k) =>
      this.chunks.has(k)
    );

    // 3. Unload chunks beyond unloadRadius (respecting hysteresis and physics guard)
    const keysToUnload: string[] = [];
    for (let i = 0; i < this.orderedChunks.length; i++) {
      const chunk = this.orderedChunks[i];
      if (
        shouldUnloadChunk(
          chunk.coord,
          playerChunk,
          px,
          pz,
          this.config,
          this.streamingConfig
        )
      ) {
        keysToUnload.push(chunk.key);
      }
    }

    let geometryChanged = false;
    for (let i = 0; i < keysToUnload.length; i++) {
      if (this.requestChunkUnload(keysToUnload[i])) {
        geometryChanged = true;
      }
    }

    // 4. Enforce hard maxActiveChunks cap by evicting farthest chunks outside highDetailRadius
    if (this.chunks.size > this.streamingConfig.maxActiveChunks) {
      if (this.enforceMaxActiveChunksCap(playerChunk)) {
        geometryChanged = true;
      }
    }

    // 5. Execute bounded per-frame chunk builds from prioritized scheduler
    const buildBudget = Math.max(
      1,
      Math.floor(
        options.maxBuildsOverride ??
          this.streamingConfig.maxChunkBuildsPerFrame
      )
    );
    const batch = this.scheduler.popBatch(buildBudget);
    for (let i = 0; i < batch.length; i++) {
      const job = batch[i];
      const executed = this.executeStreamingJob(job);
      if (executed) {
        geometryChanged = true;
      }
    }

    // Re-enforce maxActiveChunks cap after new activations
    if (this.chunks.size > this.streamingConfig.maxActiveChunks) {
      if (this.enforceMaxActiveChunksCap(playerChunk)) {
        geometryChanged = true;
      }
    }

    if (geometryChanged) {
      this.recomputeActiveWorldBounds();
      if (this.isAnyDebugVisualEnabled()) {
        this.debugDirty = true;
      }
    }

    if (this.debugDirty && this.isAnyDebugVisualEnabled()) {
      this.debugDirty = false;
      this.rebuildDebugHelpers();
    }
  }

  private executeStreamingJob(job: TerrainStreamingJob): boolean {
    if (this.disposed) return false;
    const existing = this.chunks.get(job.key) ?? null;

    // Skip if already active at exact target LOD
    if (existing && existing.lod === job.targetLOD) {
      existing.lifecycleState = 'ACTIVE';
      this.scheduler.markActive(job.key);
      return false;
    }

    try {
      if (this.onBeforeBuildChunk) {
        this.onBeforeBuildChunk(job.coord, job.targetLOD);
      }
      this.buildAndActivateChunk(
        job.coord,
        job.targetLOD,
        existing !== null
      );
      return true;
    } catch {
      this.scheduler.handleJobFailure(job, existing !== null);
      if (existing) {
        existing.lifecycleState = 'ACTIVE';
      }
      return false;
    }
  }

  private buildAndActivateChunk(
    coord: TerrainChunkCoord,
    lod: TerrainLODLevel,
    isLODTransition: boolean
  ): TerrainChunkData {
    const cx = Math.trunc(coord.cx);
    const cz = Math.trunc(coord.cz);
    const key = getTerrainChunkKey(cx, cz);
    const existing = this.chunks.get(key) ?? null;

    const t0 = nowMs();

    const bounds = getChunkBounds({ cx, cz }, this.config);
    const center = getChunkCenterWorld({ cx, cz }, this.config);
    const heightfield = generateTerrainChunkHeightfieldForLOD(
      { cx, cz },
      this.config,
      lod
    );

    const edgeStitch = computeChunkEdgeStitch({ cx, cz }, lod, (nx, nz) => {
      const neighbor = this.chunks.get(getTerrainChunkKey(nx, nz));
      return neighbor ? neighbor.lod : null;
    });

    const geometry = buildTerrainChunkGeometry(
      { cx, cz },
      heightfield,
      this.config,
      lod,
      edgeStitch
    );

    const elapsedMs = Math.max(0, nowMs() - t0);
    const memoryBytes = estimateGeometryMemoryBytes(
      geometry,
      heightfield.heights.byteLength
    );

    this.scheduler.transitionState(key, 'READY');

    if (!this.sharedMaterial) {
      this.sharedMaterial = createIcyTerrainMaterial();
    }

    let chunk: TerrainChunkData;
    if (existing) {
      // Atomic geometry swap on existing mesh — zero scene flicker, dispose old geometry cleanly
      const oldGeo = existing.geometry;
      const oldMem = existing.memoryBytes;
      existing.heightfield = heightfield;
      existing.geometry = geometry;
      existing.lod = lod;
      existing.edgeStitch = edgeStitch;
      existing.memoryBytes = memoryBytes;
      existing.lastBuildMs = elapsedMs;
      existing.lifecycleState = 'ACTIVE';
      existing.mesh.geometry = geometry;
      oldGeo.dispose();

      this.estimatedGeometryMemoryBytes = Math.max(
        0,
        this.estimatedGeometryMemoryBytes - oldMem + memoryBytes
      );
      chunk = existing;
    } else {
      const mesh = new THREE.Mesh(geometry, this.sharedMaterial);
      mesh.name =
        cx === 0 && cz === 0
          ? 'nova7_terrain_mesh'
          : `nova7_terrain_chunk_${cx}_${cz}`;
      mesh.position.set(center.x, 0, center.z);
      mesh.receiveShadow = this.enableShadows;
      mesh.castShadow = false;

      this.group.add(mesh);

      chunk = {
        key,
        coord: { cx, cz },
        bounds,
        heightfield,
        geometry,
        mesh,
        lod,
        lifecycleState: 'ACTIVE',
        edgeStitch,
        memoryBytes,
        lastBuildMs: elapsedMs,
      };
      this.chunks.set(key, chunk);
      this.orderedChunks.push(chunk);
      this.estimatedGeometryMemoryBytes += memoryBytes;
    }

    this.scheduler.markActive(key);
    this.timingTracker.record(elapsedMs);
    this.totalGeneratedChunks++;
    if (isLODTransition) {
      this.totalLODTransitions++;
    }

    // Restitch up to 4 cardinal neighbors via lightweight index-only swap
    this.restitchCardinalNeighbors(cx, cz);

    return chunk;
  }

  private restitchCardinalNeighbors(cx: number, cz: number): void {
    const offsets: ReadonlyArray<[number, number]> = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const nx = cx + offsets[i][0];
      const nz = cz + offsets[i][1];
      const neighbor = this.chunks.get(getTerrainChunkKey(nx, nz));
      if (!neighbor) continue;

      const nextStitch = computeChunkEdgeStitch(
        neighbor.coord,
        neighbor.lod,
        (ax, az) => {
          const adj = this.chunks.get(getTerrainChunkKey(ax, az));
          return adj ? adj.lod : null;
        }
      );

      if (!edgeStitchEquals(neighbor.edgeStitch, nextStitch)) {
        const prevMem = neighbor.memoryBytes;
        updateTerrainChunkEdgeStitch(
          neighbor.geometry,
          neighbor.heightfield.cols,
          neighbor.heightfield.rows,
          nextStitch
        );
        neighbor.edgeStitch = nextStitch;
        const nextMem = estimateGeometryMemoryBytes(
          neighbor.geometry,
          neighbor.heightfield.heights.byteLength
        );
        neighbor.memoryBytes = nextMem;
        this.estimatedGeometryMemoryBytes = Math.max(
          0,
          this.estimatedGeometryMemoryBytes - prevMem + nextMem
        );
        this.totalEdgeRestitches++;
      }
    }
  }

  private requestChunkUnload(key: string): boolean {
    const chunk = this.chunks.get(key);
    if (!chunk) return false;

    this.scheduler.markUnloading(key);
    chunk.lifecycleState = 'UNLOADING';

    if (this.physicsCriticalSectionDepth > 0) {
      this.deferredUnloadKeys.add(key);
      return false;
    }

    return this.disposeChunkImmediate(key);
  }

  private flushDeferredUnloads(): void {
    const keys = Array.from(this.deferredUnloadKeys);
    this.deferredUnloadKeys.clear();
    let changed = false;
    for (let i = 0; i < keys.length; i++) {
      if (this.disposeChunkImmediate(keys[i])) {
        changed = true;
      }
    }
    if (changed) {
      this.recomputeActiveWorldBounds();
      if (this.isAnyDebugVisualEnabled()) {
        this.rebuildDebugHelpers();
      }
    }
  }

  private disposeChunkImmediate(key: string): boolean {
    const chunk = this.chunks.get(key);
    if (!chunk) {
      this.scheduler.markAbsent(key);
      return false;
    }

    const { cx, cz } = chunk.coord;
    // Strict order: remove from scene graph BEFORE disposing GPU geometry
    this.group.remove(chunk.mesh);
    chunk.geometry.dispose();
    // NOTE: Never dispose sharedMaterial here — shared across all active chunks!

    this.chunks.delete(key);
    const idx = this.orderedChunks.indexOf(chunk);
    if (idx !== -1) {
      this.orderedChunks.splice(idx, 1);
    }

    this.estimatedGeometryMemoryBytes = Math.max(
      0,
      this.estimatedGeometryMemoryBytes - chunk.memoryBytes
    );
    this.totalUnloadedChunks++;
    this.scheduler.markAbsent(key);

    // Restitch remaining cardinal neighbors so edges stay cleanly configured
    this.restitchCardinalNeighbors(cx, cz);
    return true;
  }

  private enforceMaxActiveChunksCap(playerChunk: TerrainChunkCoord): boolean {
    const excess = this.chunks.size - this.streamingConfig.maxActiveChunks;
    if (excess <= 0) return false;

    const candidates: Array<{ key: string; dist: number }> = [];
    for (let i = 0; i < this.orderedChunks.length; i++) {
      const c = this.orderedChunks[i];
      const dist = getChunkChebyshevDistance(c.coord, playerChunk);
      // Never evict player's immediate high-detail neighborhood
      if (dist <= this.streamingConfig.highDetailRadius) continue;
      candidates.push({ key: c.key, dist });
    }
    candidates.sort((a, b) => b.dist - a.dist);

    let removedAny = false;
    const limit = Math.min(excess, candidates.length);
    for (let i = 0; i < limit; i++) {
      if (this.requestChunkUnload(candidates[i].key)) {
        removedAny = true;
      }
    }
    return removedAny;
  }

  private recomputeActiveWorldBounds(): void {
    if (this.orderedChunks.length === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < this.orderedChunks.length; i++) {
      const b = this.orderedChunks[i].bounds;
      if (b.minX < minX) minX = b.minX;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.minZ < minZ) minZ = b.minZ;
      if (b.maxZ > maxZ) maxZ = b.maxZ;
    }
    this.worldMinX = minX;
    this.worldMaxX = maxX;
    this.worldMinZ = minZ;
    this.worldMaxZ = maxZ;
  }

  /**
   * Cross-chunk global surface height + normal query.
   *
   * - Before streaming starts (`streamingActive === false`): preserves exact Stage 2.0B.3.1
   *   bounded 3x3 contract (returns `inBounds: false, height: null` outside initial bounds).
   * - When streaming is active: ALWAYS returns LOD-independent authoritative HIGH-resolution
   *   surface data for any finite `(worldX, worldZ)`. Uses fast cached HIGH chunk heightfield
   *   when available; falls back to `sampleAuthoritativeGlobalSurface` on MEDIUM/LOW/QUEUED/ABSENT
   *   chunks and urgently enqueues missing nearby chunks.
   */
  public sampleSurface(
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
      this.disposed ||
      !this.initialized ||
      !Number.isFinite(worldX) ||
      !Number.isFinite(worldZ)
    ) {
      target.inBounds = false;
      target.height = null;
      target.normal.x = 0;
      target.normal.y = 1;
      target.normal.z = 0;
      target.slopeY = 1;
      return target;
    }

    if (!this.streamingActive) {
      if (
        worldX < this.worldMinX ||
        worldX > this.worldMaxX ||
        worldZ < this.worldMinZ ||
        worldZ > this.worldMaxZ
      ) {
        target.inBounds = false;
        target.height = null;
        target.normal.x = 0;
        target.normal.y = 1;
        target.normal.z = 0;
        target.slopeY = 1;
        return target;
      }

      const rawCoord = worldToChunkCoord(worldX, worldZ, this.config);
      const r = this.config.gridRadius;
      const cx = Math.max(-r, Math.min(r, rawCoord.cx));
      const cz = Math.max(-r, Math.min(r, rawCoord.cz));

      const chunk = this.chunks.get(getTerrainChunkKey(cx, cz));
      if (!chunk) {
        target.inBounds = false;
        target.height = null;
        target.normal.x = 0;
        target.normal.y = 1;
        target.normal.z = 0;
        target.slopeY = 1;
        return target;
      }

      return sampleTerrainSurface(chunk.heightfield, worldX, worldZ, target);
    }

    // Dynamic streaming active: authoritative LOD-independent lookup
    const coord = worldToChunkCoord(worldX, worldZ, this.config);
    const key = getTerrainChunkKey(coord.cx, coord.cz);
    const chunk = this.chunks.get(key);

    if (chunk && chunk.lod === TerrainLODLevel.HIGH) {
      return sampleTerrainSurface(chunk.heightfield, worldX, worldZ, target);
    }

    // If a queried near-player chunk is missing or coarse, urgently prioritize HIGH build
    if (
      getChunkChebyshevDistance(coord, this.lastPlayerChunk) <=
      this.streamingConfig.highDetailRadius
    ) {
      this.scheduler.enqueue(coord, TerrainLODLevel.HIGH, 150_000, {
        urgent: true,
        isLODTransition: chunk !== undefined,
      });
    }

    return sampleAuthoritativeGlobalSurface(
      worldX,
      worldZ,
      this.config,
      target
    );
  }

  public getSurfaceHeightAt(worldX: number, worldZ: number): number | null {
    const sample = this.sampleSurface(worldX, worldZ);
    return sample.inBounds ? sample.height : null;
  }

  public getStreamingStats(): TerrainStreamingStats {
    let highLODChunks = 0;
    let mediumLODChunks = 0;
    let lowLODChunks = 0;
    for (let i = 0; i < this.orderedChunks.length; i++) {
      const lod = this.orderedChunks[i].lod;
      if (lod === TerrainLODLevel.HIGH) highLODChunks++;
      else if (lod === TerrainLODLevel.MEDIUM) mediumLODChunks++;
      else lowLODChunks++;
    }
    const sc = this.scheduler.getStateCounts();

    return {
      activeChunks: this.chunks.size,
      highLODChunks,
      mediumLODChunks,
      lowLODChunks,
      queuedChunks: this.scheduler.getQueuedCount(),
      generatingChunks: sc.generating,
      unloadingChunks: sc.unloading + this.deferredUnloadKeys.size,
      totalGeneratedChunks: this.totalGeneratedChunks,
      totalUnloadedChunks: this.totalUnloadedChunks,
      totalLODTransitions: this.totalLODTransitions,
      totalEdgeRestitches: this.totalEdgeRestitches,
      totalCanceledJobs: this.scheduler.getTotalCanceledJobs(),
      totalFailedJobs: this.scheduler.getTotalFailedJobs(),
      lastChunkBuildMs: this.timingTracker.getLastMs(),
      averageChunkBuildMs: this.timingTracker.getAverageMs(),
      maxChunkBuildMs: this.timingTracker.getMaxMs(),
      estimatedGeometryMemoryBytes: this.estimatedGeometryMemoryBytes,
      playerChunkX: this.lastPlayerChunk.cx,
      playerChunkZ: this.lastPlayerChunk.cz,
    };
  }

  private isAnyDebugVisualEnabled(): boolean {
    return this.debugEnabled || this.debugLODEnabled;
  }

  public setDebugChunksEnabled(enabled: boolean): void {
    if (this.disposed) return;
    if (this.debugEnabled === enabled) return;
    this.debugEnabled = enabled;
    this.refreshDebugHelpers();
  }

  public setDebugLODEnabled(enabled: boolean): void {
    if (this.disposed) return;
    if (this.debugLODEnabled === enabled) return;
    this.debugLODEnabled = enabled;
    this.refreshDebugHelpers();
  }

  public setDebugStreamingEnabled(enabled: boolean): void {
    if (this.disposed) return;
    this.debugStreamingEnabled = enabled;
  }

  public isDebugChunksEnabled(): boolean {
    return this.debugEnabled;
  }

  public isDebugLODEnabled(): boolean {
    return this.debugLODEnabled;
  }

  public isDebugStreamingEnabled(): boolean {
    return this.debugStreamingEnabled;
  }

  private refreshDebugHelpers(): void {
    if (this.isAnyDebugVisualEnabled()) {
      if (this.initialized) {
        this.rebuildDebugHelpers();
      }
    } else {
      this.clearDebugHelpers();
    }
  }

  public getDebugInfo(): TerrainDebugChunksInfo {
    const chunks: TerrainDebugChunkEntry[] = [];
    for (let i = 0; i < this.orderedChunks.length; i++) {
      const c = this.orderedChunks[i];
      chunks.push({
        key: c.key,
        cx: c.coord.cx,
        cz: c.coord.cz,
        centerX: c.bounds.centerX,
        centerZ: c.bounds.centerZ,
        minX: c.bounds.minX,
        maxX: c.bounds.maxX,
        minZ: c.bounds.minZ,
        maxZ: c.bounds.maxZ,
        lod: c.lod,
        lifecycleState: c.lifecycleState,
        edgeStitch: { ...c.edgeStitch },
        memoryBytes: c.memoryBytes,
      });
    }
    return {
      enabled:
        this.debugEnabled ||
        this.debugLODEnabled ||
        this.debugStreamingEnabled,
      debugLOD: this.debugLODEnabled,
      debugStreaming: this.debugStreamingEnabled,
      chunkCount: this.chunks.size,
      chunkWidth: this.config.chunkWidth,
      chunkDepth: this.config.chunkDepth,
      worldBounds: this.getWorldBounds(),
      chunks,
      streaming: this.getStreamingStats(),
    };
  }

  private rebuildDebugHelpers(): void {
    this.clearDebugHelpers();
    if (!this.initialized || this.disposed) return;

    const dbgGroup = new THREE.Group();
    dbgGroup.name = 'nova7_terrain_debug_chunks';

    const defaultBorderMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const highMat = new THREE.LineBasicMaterial({
      color: getLODColorHex(TerrainLODLevel.HIGH),
      transparent: true,
      opacity: 0.85,
    });
    const medMat = new THREE.LineBasicMaterial({
      color: getLODColorHex(TerrainLODLevel.MEDIUM),
      transparent: true,
      opacity: 0.82,
    });
    const lowMat = new THREE.LineBasicMaterial({
      color: getLODColorHex(TerrainLODLevel.LOW),
      transparent: true,
      opacity: 0.78,
    });
    this.debugDisposables.push(defaultBorderMat, highMat, medMat, lowMat);

    const lift = 0.16;

    for (let i = 0; i < this.orderedChunks.length; i++) {
      const chunk = this.orderedChunks[i];
      const { minX, maxX, minZ, maxZ, centerX, centerZ } = chunk.bounds;
      const hf = chunk.heightfield;
      const cols = hf.cols;
      const rows = hf.rows;
      const heights = hf.heights;

      // Read perimeter elevations directly from cached chunk heightfield (zero noise cost!)
      const stride = Math.max(1, Math.floor((cols - 1) / 28));
      const pts: THREE.Vector3[] = [];

      for (let ix = 0; ix < cols - 1; ix += stride) {
        const x = minX + ((maxX - minX) * ix) / (cols - 1);
        pts.push(new THREE.Vector3(x, heights[ix] + lift, minZ));
      }
      for (let iz = 0; iz < rows - 1; iz += stride) {
        const z = minZ + ((maxZ - minZ) * iz) / (rows - 1);
        pts.push(
          new THREE.Vector3(maxX, heights[iz * cols + (cols - 1)] + lift, z)
        );
      }
      for (let ix = cols - 1; ix > 0; ix -= stride) {
        const x = minX + ((maxX - minX) * ix) / (cols - 1);
        pts.push(
          new THREE.Vector3(x, heights[(rows - 1) * cols + ix] + lift, maxZ)
        );
      }
      for (let iz = rows - 1; iz >= 0; iz -= stride) {
        const z = minZ + ((maxZ - minZ) * iz) / (rows - 1);
        pts.push(new THREE.Vector3(minX, heights[iz * cols] + lift, z));
      }

      const mat = this.debugLODEnabled
        ? chunk.lod === TerrainLODLevel.HIGH
          ? highMat
          : chunk.lod === TerrainLODLevel.MEDIUM
            ? medMat
            : lowMat
        : defaultBorderMat;

      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lineGeo, mat);
      line.name = `debug_chunk_border_${chunk.key}`;
      dbgGroup.add(line);
      this.debugDisposables.push(lineGeo);

      const labelText = this.debugLODEnabled
        ? `(${chunk.coord.cx},${chunk.coord.cz}) ${chunk.lod}`
        : `CHUNK (${chunk.coord.cx}, ${chunk.coord.cz})`;
      const labelSprite = this.createChunkLabelSprite(labelText, chunk.lod);
      if (labelSprite) {
        const midIx = Math.floor(cols / 2);
        const midIz = Math.floor(rows / 2);
        const centerH = heights[midIz * cols + midIx];
        labelSprite.position.set(centerX, centerH + 8.5, centerZ);
        dbgGroup.add(labelSprite);
      }
    }

    this.group.add(dbgGroup);
    this.debugGroup = dbgGroup;
  }

  private createChunkLabelSprite(
    text: string,
    lod: TerrainLODLevel
  ): THREE.Sprite | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const strokeColor = this.debugLODEnabled
      ? lod === TerrainLODLevel.HIGH
        ? 'rgba(34, 197, 94, 0.9)'
        : lod === TerrainLODLevel.MEDIUM
          ? 'rgba(245, 158, 11, 0.9)'
          : 'rgba(56, 189, 248, 0.9)'
      : 'rgba(56, 189, 248, 0.85)';

    ctx.fillStyle = 'rgba(8, 15, 32, 0.82)';
    ctx.fillRect(4, 8, 248, 48);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 8, 248, 48);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(16, 4, 1);
    this.debugDisposables.push(texture, mat);
    return sprite;
  }

  private clearDebugHelpers(): void {
    if (this.debugGroup) {
      this.group.remove(this.debugGroup);
      this.debugGroup = null;
    }
    for (let i = 0; i < this.debugDisposables.length; i++) {
      this.debugDisposables[i].dispose();
    }
    this.debugDisposables.length = 0;
  }

  public dispose(parent?: THREE.Object3D): void {
    if (this.disposed) return;
    this.disposed = true;
    this.deferredUnloadKeys.clear();
    this.scheduler.clear();
    this.clearDebugHelpers();

    for (let i = 0; i < this.orderedChunks.length; i++) {
      const chunk = this.orderedChunks[i];
      this.group.remove(chunk.mesh);
      chunk.geometry.dispose();
    }
    this.orderedChunks.length = 0;
    this.chunks.clear();
    this.estimatedGeometryMemoryBytes = 0;

    if (this.sharedMaterial) {
      this.sharedMaterial.dispose();
      this.sharedMaterial = null;
    }

    if (parent && this.group.parent === parent) {
      parent.remove(this.group);
    } else if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
  }
}
