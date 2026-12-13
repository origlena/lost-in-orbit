import { AssetQualityProfile } from './AssetQualityProfile';

export type AssetLifecycleState =
  | 'REGISTER'
  | 'REQUEST'
  | 'LOADING'
  | 'VALIDATING'
  | 'CACHED'
  | 'INSTANTIATED'
  | 'RELEASED'
  | 'RETRYING'
  | 'FAILED';

export type AssetKind = 'model' | 'texture' | 'material';

export interface AssetDiagnosticEntry {
  id: string;
  kind: AssetKind;
  url: string;
  state: AssetLifecycleState;
  cached: boolean;
  progress: number; // 0..1
  loadDurationMs: number;
  activeInstances: number;
  estimatedMemoryBytes: number;
  estimatedGpuBytes: number;
  retryCount: number;
  cacheHits: number;
  warnings: string[];
  error: string | null;
  updatedAtMs: number;
}

export interface AssetPipelineDiagnosticsSnapshot {
  qualityProfile: AssetQualityProfile;
  totalRegistered: number;
  loadedCount: number;
  loadingCount: number;
  failedCount: number;
  cachedCount: number;
  activeModelInstances: number;
  textureCount: number;
  materialCount: number;
  activeAnimationControllers: number;
  approximateMemoryBytes: number;
  approximateGpuMemoryBytes: number;
  averageLoadDurationMs: number;
  totalCacheHits: number;
  totalCacheMisses: number;
  entries: AssetDiagnosticEntry[];
}

export interface AssetDebugHudEntry {
  id: string;
  state: AssetLifecycleState;
  durationMs: number;
  cached: boolean;
  memoryKB: number;
  instances: number;
  error: string | null;
}

export interface AssetDebugHudState {
  enabled: boolean;
  qualityProfile: AssetQualityProfile;
  totalRegistered: number;
  loadedCount: number;
  loadingCount: number;
  failedCount: number;
  cachedCount: number;
  activeModelInstances: number;
  textureCount: number;
  memoryMB: number;
  entries: AssetDebugHudEntry[];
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
 * Central asset lifecycle & diagnostic tracker for Stage 2.0C.1.
 * Tracks every registered/loaded asset through explicit lifecycle states and
 * supplies compact snapshots for `?assetDebug=1` and automated QA.
 */
export class AssetDiagnostics {
  private readonly entries = new Map<string, AssetDiagnosticEntry>();
  private totalCacheHits = 0;
  private totalCacheMisses = 0;
  private totalLoadDurationMs = 0;
  private completedLoads = 0;

  public recordRegistered(id: string, kind: AssetKind, url: string): void {
    if (this.entries.has(id)) return;
    this.entries.set(id, {
      id,
      kind,
      url,
      state: 'REGISTER',
      cached: false,
      progress: 0,
      loadDurationMs: 0,
      activeInstances: 0,
      estimatedMemoryBytes: 0,
      estimatedGpuBytes: 0,
      retryCount: 0,
      cacheHits: 0,
      warnings: [],
      error: null,
      updatedAtMs: nowMs(),
    });
  }

  public ensureEntry(
    id: string,
    kind: AssetKind,
    url: string
  ): AssetDiagnosticEntry {
    let entry = this.entries.get(id);
    if (!entry) {
      entry = {
        id,
        kind,
        url,
        state: 'REQUEST',
        cached: false,
        progress: 0,
        loadDurationMs: 0,
        activeInstances: 0,
        estimatedMemoryBytes: 0,
        estimatedGpuBytes: 0,
        retryCount: 0,
        cacheHits: 0,
        warnings: [],
        error: null,
        updatedAtMs: nowMs(),
      };
      this.entries.set(id, entry);
    } else if (url && !entry.url) {
      entry.url = url;
    }
    return entry;
  }

  public transition(
    id: string,
    kind: AssetKind,
    url: string,
    state: AssetLifecycleState,
    patch: Partial<{
      cached: boolean;
      progress: number;
      loadDurationMs: number;
      estimatedMemoryBytes: number;
      estimatedGpuBytes: number;
      retryCount: number;
      warnings: string[];
      error: string | null;
    }> = {}
  ): void {
    const entry = this.ensureEntry(id, kind, url);
    entry.state = state;
    if (patch.cached !== undefined) entry.cached = patch.cached;
    if (patch.progress !== undefined) {
      entry.progress = Math.max(0, Math.min(1, patch.progress));
    }
    if (patch.loadDurationMs !== undefined) {
      entry.loadDurationMs = Math.max(0, patch.loadDurationMs);
      if (state === 'CACHED') {
        this.totalLoadDurationMs += entry.loadDurationMs;
        this.completedLoads++;
      }
    }
    if (patch.estimatedMemoryBytes !== undefined) {
      entry.estimatedMemoryBytes = Math.max(0, patch.estimatedMemoryBytes);
    }
    if (patch.estimatedGpuBytes !== undefined) {
      entry.estimatedGpuBytes = Math.max(0, patch.estimatedGpuBytes);
    }
    if (patch.retryCount !== undefined) entry.retryCount = patch.retryCount;
    if (patch.warnings !== undefined) entry.warnings = patch.warnings.slice();
    if (patch.error !== undefined) entry.error = patch.error;
    entry.updatedAtMs = nowMs();
  }

  public recordCacheHit(id: string, kind: AssetKind, url: string): void {
    this.totalCacheHits++;
    const entry = this.ensureEntry(id, kind, url);
    entry.cacheHits++;
    entry.cached = true;
    entry.updatedAtMs = nowMs();
  }

  public recordCacheMiss(): void {
    this.totalCacheMisses++;
  }

  public incrementInstance(id: string, kind: AssetKind, url: string): void {
    const entry = this.ensureEntry(id, kind, url);
    entry.activeInstances++;
    entry.state = 'INSTANTIATED';
    entry.updatedAtMs = nowMs();
  }

  public decrementInstance(id: string, stillCached: boolean): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.activeInstances = Math.max(0, entry.activeInstances - 1);
    entry.cached = stillCached;
    if (entry.activeInstances === 0) {
      entry.state = stillCached ? 'CACHED' : 'RELEASED';
      if (!stillCached) {
        entry.estimatedMemoryBytes = 0;
        entry.estimatedGpuBytes = 0;
      }
    }
    entry.updatedAtMs = nowMs();
  }

  public markEvicted(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.cached = false;
    entry.estimatedMemoryBytes = 0;
    entry.estimatedGpuBytes = 0;
    if (entry.activeInstances === 0 && entry.state !== 'FAILED') {
      entry.state = 'RELEASED';
    }
    entry.updatedAtMs = nowMs();
  }

  public getEntry(id: string): AssetDiagnosticEntry | null {
    const entry = this.entries.get(id);
    return entry ? { ...entry, warnings: entry.warnings.slice() } : null;
  }

  public getSnapshot(params: {
    qualityProfile: AssetQualityProfile;
    totalRegistered: number;
    textureCount: number;
    materialCount: number;
    activeAnimationControllers: number;
    extraMemoryBytes?: number;
    extraGpuMemoryBytes?: number;
  }): AssetPipelineDiagnosticsSnapshot {
    let loadedCount = 0;
    let loadingCount = 0;
    let failedCount = 0;
    let cachedCount = 0;
    let activeModelInstances = 0;
    let approximateMemoryBytes = params.extraMemoryBytes ?? 0;
    let approximateGpuMemoryBytes = params.extraGpuMemoryBytes ?? 0;

    const list: AssetDiagnosticEntry[] = [];
    for (const entry of this.entries.values()) {
      list.push({ ...entry, warnings: entry.warnings.slice() });
      if (
        entry.state === 'CACHED' ||
        entry.state === 'INSTANTIATED'
      ) {
        loadedCount++;
      } else if (
        entry.state === 'REQUEST' ||
        entry.state === 'LOADING' ||
        entry.state === 'VALIDATING' ||
        entry.state === 'RETRYING'
      ) {
        loadingCount++;
      } else if (entry.state === 'FAILED') {
        failedCount++;
      }
      if (entry.cached) cachedCount++;
      if (entry.kind === 'model') {
        activeModelInstances += entry.activeInstances;
      }
      approximateMemoryBytes += entry.estimatedMemoryBytes;
      approximateGpuMemoryBytes += entry.estimatedGpuBytes;
    }

    list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    return {
      qualityProfile: params.qualityProfile,
      totalRegistered: Math.max(params.totalRegistered, this.entries.size),
      loadedCount,
      loadingCount,
      failedCount,
      cachedCount,
      activeModelInstances,
      textureCount: params.textureCount,
      materialCount: params.materialCount,
      activeAnimationControllers: params.activeAnimationControllers,
      approximateMemoryBytes,
      approximateGpuMemoryBytes,
      averageLoadDurationMs:
        this.completedLoads > 0
          ? this.totalLoadDurationMs / this.completedLoads
          : 0,
      totalCacheHits: this.totalCacheHits,
      totalCacheMisses: this.totalCacheMisses,
      entries: list,
    };
  }

  public toHudState(
    enabled: boolean,
    snapshot: AssetPipelineDiagnosticsSnapshot
  ): AssetDebugHudState {
    return {
      enabled,
      qualityProfile: snapshot.qualityProfile,
      totalRegistered: snapshot.totalRegistered,
      loadedCount: snapshot.loadedCount,
      loadingCount: snapshot.loadingCount,
      failedCount: snapshot.failedCount,
      cachedCount: snapshot.cachedCount,
      activeModelInstances: snapshot.activeModelInstances,
      textureCount: snapshot.textureCount,
      memoryMB:
        Math.round(
          ((snapshot.approximateMemoryBytes +
            snapshot.approximateGpuMemoryBytes) /
            (1024 * 1024)) *
            100
        ) / 100,
      entries: snapshot.entries.slice(0, 8).map((e) => ({
        id: e.id,
        state: e.state,
        durationMs: Math.round(e.loadDurationMs * 10) / 10,
        cached: e.cached,
        memoryKB: Math.round((e.estimatedMemoryBytes + e.estimatedGpuBytes) / 1024),
        instances: e.activeInstances,
        error: e.error,
      })),
    };
  }

  public clear(): void {
    this.entries.clear();
    this.totalCacheHits = 0;
    this.totalCacheMisses = 0;
    this.totalLoadDurationMs = 0;
    this.completedLoads = 0;
  }
}
