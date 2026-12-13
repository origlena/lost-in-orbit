/**
 * Centralized configuration for Stage 2.0B.3.2 Dynamic Terrain Streaming & LOD.
 */

export enum TerrainLODLevel {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export type TerrainChunkLifecycleState =
  | 'ABSENT'
  | 'QUEUED'
  | 'GENERATING'
  | 'READY'
  | 'ACTIVE'
  | 'UNLOADING';

export interface TerrainStreamingConfig {
  /** Chebyshev chunk radius (in chunks) around player rendered at HIGH LOD. */
  highDetailRadius: number;
  /** Chebyshev chunk radius (in chunks) around player rendered at MEDIUM LOD. */
  mediumDetailRadius: number;
  /** Chebyshev chunk radius (in chunks) around player rendered at LOW LOD. */
  lowDetailRadius: number;
  /** Chebyshev chunk radius beyond which loaded chunks are unloaded. */
  unloadRadius: number;
  /** Hard cap on simultaneously active terrain chunks in memory. */
  maxActiveChunks: number;
  /** Maximum chunk builds/rebuilds executed per frame to preserve frame pacing. */
  maxChunkBuildsPerFrame: number;
  /** Maximum pending streaming jobs held in scheduler queue. */
  maxQueuedJobs: number;
  /** Deadband hysteresis (in chunk units) preventing LOD thrashing at boundaries. */
  lodHysteresisChunks: number;
  /** Maximum automatic retries for a failed chunk generation job. */
  maxRetriesPerChunk: number;
  /** Cooldown (seconds) before retrying a failed chunk job. */
  retryCooldownSeconds: number;
}

export type TerrainStreamingConfigInput = Partial<TerrainStreamingConfig>;

export const DEFAULT_TERRAIN_STREAMING_CONFIG: Readonly<TerrainStreamingConfig> =
  {
    highDetailRadius: 1, // 3 x 3 = 9 HIGH chunks around player
    mediumDetailRadius: 2, // 5 x 5 - 3 x 3 = 16 MEDIUM chunks
    lowDetailRadius: 3, // 7 x 7 - 5 x 5 = 24 LOW chunks (49 active total)
    unloadRadius: 4, // Hysteresis unload ring beyond lowDetailRadius
    maxActiveChunks: 81, // Hard upper cap (9 x 9 max safety ceiling)
    maxChunkBuildsPerFrame: 1, // Bounded per-frame build work
    maxQueuedJobs: 64, // Bounded priority queue
    lodHysteresisChunks: 0.25, // Quarter-chunk deadband prevents oscillation
    maxRetriesPerChunk: 2,
    retryCooldownSeconds: 0.75,
  };

/**
 * Lattice stride (in base HIGH-resolution grid cells) for each deterministic LOD level.
 * HIGH = 112 segments (stride 1), MEDIUM = 56 segments (stride 2), LOW = 28 segments (stride 4).
 */
export function getLODLatticeStep(lod: TerrainLODLevel): 1 | 2 | 4 {
  switch (lod) {
    case TerrainLODLevel.HIGH:
      return 1;
    case TerrainLODLevel.MEDIUM:
      return 2;
    case TerrainLODLevel.LOW:
      return 4;
  }
}

/**
 * Returns the exact segment count for a chunk at the given LOD level.
 * Guarantees an integer divisor >= 4 that evenly divides baseResolution when possible.
 */
export function getLODSegmentCount(
  baseResolution: number,
  lod: TerrainLODLevel
): number {
  const step = getLODLatticeStep(lod);
  const safeBase = Math.max(4, Math.floor(baseResolution));
  if (safeBase % step === 0 && safeBase / step >= 4) {
    return safeBase / step;
  }
  return Math.max(4, Math.floor(safeBase / step));
}

export function getLODOrderIndex(lod: TerrainLODLevel): 0 | 1 | 2 {
  switch (lod) {
    case TerrainLODLevel.HIGH:
      return 0;
    case TerrainLODLevel.MEDIUM:
      return 1;
    case TerrainLODLevel.LOW:
      return 2;
  }
}

/**
 * Validates and clamps streaming configuration so radius ordering and budgets
 * remain strictly legal and bounded.
 */
export function normalizeTerrainStreamingConfig(
  input: TerrainStreamingConfigInput = {}
): TerrainStreamingConfig {
  const highDetailRadius = Math.max(
    1,
    Math.min(
      3,
      Math.floor(
        Number.isFinite(input.highDetailRadius)
          ? (input.highDetailRadius as number)
          : DEFAULT_TERRAIN_STREAMING_CONFIG.highDetailRadius
      )
    )
  );

  const mediumDetailRadius = Math.max(
    highDetailRadius,
    Math.min(
      5,
      Math.floor(
        Number.isFinite(input.mediumDetailRadius)
          ? (input.mediumDetailRadius as number)
          : Math.max(
              highDetailRadius + 1,
              DEFAULT_TERRAIN_STREAMING_CONFIG.mediumDetailRadius
            )
      )
    )
  );

  const lowDetailRadius = Math.max(
    mediumDetailRadius,
    Math.min(
      6,
      Math.floor(
        Number.isFinite(input.lowDetailRadius)
          ? (input.lowDetailRadius as number)
          : Math.max(
              mediumDetailRadius + 1,
              DEFAULT_TERRAIN_STREAMING_CONFIG.lowDetailRadius
            )
      )
    )
  );

  const unloadRadius = Math.max(
    lowDetailRadius + 1,
    Math.min(
      8,
      Math.floor(
        Number.isFinite(input.unloadRadius)
          ? (input.unloadRadius as number)
          : Math.max(
              lowDetailRadius + 1,
              DEFAULT_TERRAIN_STREAMING_CONFIG.unloadRadius
            )
      )
    )
  );

  const minActiveForLowRing = (2 * lowDetailRadius + 1) ** 2;
  const requestedMaxActive = Number.isFinite(input.maxActiveChunks)
    ? Math.floor(input.maxActiveChunks as number)
    : DEFAULT_TERRAIN_STREAMING_CONFIG.maxActiveChunks;
  const maxActiveChunks = Math.max(
    9,
    Math.min(169, Math.max(requestedMaxActive, Math.min(minActiveForLowRing, 81)))
  );

  const maxChunkBuildsPerFrame = Math.max(
    1,
    Math.min(
      8,
      Math.floor(
        Number.isFinite(input.maxChunkBuildsPerFrame)
          ? (input.maxChunkBuildsPerFrame as number)
          : DEFAULT_TERRAIN_STREAMING_CONFIG.maxChunkBuildsPerFrame
      )
    )
  );

  const maxQueuedJobs = Math.max(
    9,
    Math.min(
      256,
      Math.floor(
        Number.isFinite(input.maxQueuedJobs)
          ? (input.maxQueuedJobs as number)
          : DEFAULT_TERRAIN_STREAMING_CONFIG.maxQueuedJobs
      )
    )
  );

  const lodHysteresisChunks = Math.max(
    0,
    Math.min(
      0.49,
      Number.isFinite(input.lodHysteresisChunks)
        ? (input.lodHysteresisChunks as number)
        : DEFAULT_TERRAIN_STREAMING_CONFIG.lodHysteresisChunks
    )
  );

  const maxRetriesPerChunk = Math.max(
    0,
    Math.min(
      5,
      Math.floor(
        Number.isFinite(input.maxRetriesPerChunk)
          ? (input.maxRetriesPerChunk as number)
          : DEFAULT_TERRAIN_STREAMING_CONFIG.maxRetriesPerChunk
      )
    )
  );

  const retryCooldownSeconds = Math.max(
    0.05,
    Math.min(
      10,
      Number.isFinite(input.retryCooldownSeconds)
        ? (input.retryCooldownSeconds as number)
        : DEFAULT_TERRAIN_STREAMING_CONFIG.retryCooldownSeconds
    )
  );

  return {
    highDetailRadius,
    mediumDetailRadius,
    lowDetailRadius,
    unloadRadius,
    maxActiveChunks,
    maxChunkBuildsPerFrame,
    maxQueuedJobs,
    lodHysteresisChunks,
    maxRetriesPerChunk,
    retryCooldownSeconds,
  };
}

/**
 * Legal chunk lifecycle state transitions enforced by the streaming scheduler.
 */
export const ALLOWED_LIFECYCLE_TRANSITIONS: Readonly<
  Record<TerrainChunkLifecycleState, ReadonlyArray<TerrainChunkLifecycleState>>
> = {
  ABSENT: ['QUEUED', 'GENERATING', 'ACTIVE'],
  QUEUED: ['GENERATING', 'ABSENT', 'UNLOADING'],
  GENERATING: ['READY', 'QUEUED', 'ABSENT', 'UNLOADING'],
  READY: ['ACTIVE', 'UNLOADING'],
  ACTIVE: ['QUEUED', 'UNLOADING'],
  UNLOADING: ['ABSENT'],
};

export function isValidLifecycleTransition(
  from: TerrainChunkLifecycleState,
  to: TerrainChunkLifecycleState
): boolean {
  if (from === to) return true;
  return ALLOWED_LIFECYCLE_TRANSITIONS[from].includes(to);
}
