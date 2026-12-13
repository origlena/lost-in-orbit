import * as THREE from 'three';
import { TerrainLODLevel } from './TerrainStreamingConfig';

export interface TerrainStreamingStats {
  activeChunks: number;
  highLODChunks: number;
  mediumLODChunks: number;
  lowLODChunks: number;
  queuedChunks: number;
  generatingChunks: number;
  unloadingChunks: number;
  totalGeneratedChunks: number;
  totalUnloadedChunks: number;
  totalLODTransitions: number;
  totalEdgeRestitches: number;
  totalCanceledJobs: number;
  totalFailedJobs: number;
  lastChunkBuildMs: number;
  averageChunkBuildMs: number;
  maxChunkBuildMs: number;
  estimatedGeometryMemoryBytes: number;
  playerChunkX: number;
  playerChunkZ: number;
}

export function createEmptyTerrainStreamingStats(): TerrainStreamingStats {
  return {
    activeChunks: 0,
    highLODChunks: 0,
    mediumLODChunks: 0,
    lowLODChunks: 0,
    queuedChunks: 0,
    generatingChunks: 0,
    unloadingChunks: 0,
    totalGeneratedChunks: 0,
    totalUnloadedChunks: 0,
    totalLODTransitions: 0,
    totalEdgeRestitches: 0,
    totalCanceledJobs: 0,
    totalFailedJobs: 0,
    lastChunkBuildMs: 0,
    averageChunkBuildMs: 0,
    maxChunkBuildMs: 0,
    estimatedGeometryMemoryBytes: 0,
    playerChunkX: 0,
    playerChunkZ: 0,
  };
}

/**
 * Estimates total CPU/GPU buffer footprint (in bytes) for a terrain chunk
 * BufferGeometry + heightfield Float32Array.
 */
export function estimateGeometryMemoryBytes(
  geometry: THREE.BufferGeometry,
  heightfieldBytes = 0
): number {
  let bytes = Math.max(0, heightfieldBytes);
  const attrs = geometry.attributes;
  for (const key of Object.keys(attrs)) {
    const attr = attrs[key];
    if (attr && attr.array && typeof attr.array.byteLength === 'number') {
      bytes += attr.array.byteLength;
    }
  }
  const index = geometry.getIndex();
  if (index && index.array && typeof index.array.byteLength === 'number') {
    bytes += index.array.byteLength;
  }
  return bytes;
}

/**
 * Rolling build-time statistics tracker with bounded memory.
 */
export class StreamingTimingTracker {
  private readonly samples: number[] = [];
  private readonly maxSamples: number;
  private lastMs = 0;
  private maxMs = 0;
  private sumMs = 0;

  constructor(maxSamples = 64) {
    this.maxSamples = Math.max(4, maxSamples);
  }

  public record(ms: number): void {
    const safeMs = Number.isFinite(ms) && ms >= 0 ? ms : 0;
    this.lastMs = safeMs;
    if (safeMs > this.maxMs) this.maxMs = safeMs;
    this.samples.push(safeMs);
    this.sumMs += safeMs;
    if (this.samples.length > this.maxSamples) {
      const evicted = this.samples.shift() ?? 0;
      this.sumMs = Math.max(0, this.sumMs - evicted);
    }
  }

  public getLastMs(): number {
    return this.lastMs;
  }

  public getAverageMs(): number {
    return this.samples.length > 0 ? this.sumMs / this.samples.length : 0;
  }

  public getMaxMs(): number {
    return this.maxMs;
  }

  public reset(): void {
    this.samples.length = 0;
    this.lastMs = 0;
    this.maxMs = 0;
    this.sumMs = 0;
  }
}

export function formatLODCountSummary(stats: TerrainStreamingStats): string {
  return `LOD H:${stats.highLODChunks} M:${stats.mediumLODChunks} L:${stats.lowLODChunks}`;
}

export function formatStreamingSummary(stats: TerrainStreamingStats): string {
  const memMB = (stats.estimatedGeometryMemoryBytes / (1024 * 1024)).toFixed(2);
  return `ACT:${stats.activeChunks} Q:${stats.queuedChunks} UNL:${stats.totalUnloadedChunks} ${stats.averageChunkBuildMs.toFixed(1)}ms ${memMB}MB`;
}

export function getLODColorHex(lod: TerrainLODLevel): number {
  switch (lod) {
    case TerrainLODLevel.HIGH:
      return 0x22c55e; // emerald green
    case TerrainLODLevel.MEDIUM:
      return 0xf59e0b; // amber
    case TerrainLODLevel.LOW:
      return 0x38bdf8; // sky blue
  }
}
