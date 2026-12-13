import { Vec3 } from '../../engine/types';
import {
  DEFAULT_WORLD_RUNTIME_CONFIG,
  IWorldRuntime,
  WorldRuntimeConfig,
  WorldRuntimeType,
} from './WorldRuntimeTypes';

export type WorldRuntimeFactory = () => IWorldRuntime;

export interface WorldRuntimeManagerOptions {
  config?: Partial<WorldRuntimeConfig>;
  onFallback?: (reason: string) => void;
}

/**
 * Owns the single active world runtime instance, enforcing feature-flagged runtime selection,
 * safe initialization fallback to legacy 'voxel' runtime on errors, and strict disposal
 * whenever switching or tearing down. Never permits two world runtimes to run simultaneously.
 */
export class WorldRuntimeManager {
  private readonly factories = new Map<WorldRuntimeType, WorldRuntimeFactory>();
  private readonly config: WorldRuntimeConfig;
  private readonly onFallback?: (reason: string) => void;

  private activeRuntime: IWorldRuntime | null = null;
  private lastFallbackReason: string | null = null;
  private disposed = false;

  constructor(options: WorldRuntimeManagerOptions = {}) {
    this.config = {
      ...DEFAULT_WORLD_RUNTIME_CONFIG,
      ...options.config,
    };
    this.onFallback = options.onFallback;
  }

  public getConfig(): Readonly<WorldRuntimeConfig> {
    return { ...this.config };
  }

  public getLastFallbackReason(): string | null {
    return this.lastFallbackReason;
  }

  public registerRuntimeFactory(
    type: WorldRuntimeType,
    factory: WorldRuntimeFactory
  ): void {
    if (this.disposed) {
      throw new Error('Cannot register runtime factory on a disposed WorldRuntimeManager.');
    }
    this.factories.set(type, factory);
  }

  public getActiveRuntime(): IWorldRuntime | null {
    return this.activeRuntime;
  }

  public getActiveRuntimeType(): WorldRuntimeType | null {
    return this.activeRuntime?.runtimeType ?? null;
  }

  /**
   * Initializes the configured runtime (default 'voxel'). If a non-voxel prototype is requested
   * while disabled by feature flags or fails during creation/initialization, cleans up any
   * partial instance and safely falls back to 'voxel' when `enableLegacyVoxelFallback` is enabled.
   */
  public activateConfiguredRuntime(): IWorldRuntime {
    return this.switchRuntime(this.config.activeRuntime);
  }

  public switchRuntime(requestedType: WorldRuntimeType): IWorldRuntime {
    if (this.disposed) {
      throw new Error('Cannot switch runtime on a disposed WorldRuntimeManager.');
    }

    let targetType: WorldRuntimeType = requestedType;
    this.lastFallbackReason = null;

    if (targetType === 'terrain' && !this.config.enableTerrainPrototype) {
      const reason =
        'Terrain prototype runtime requested while enableTerrainPrototype=false; falling back to legacy voxel runtime.';
      this.recordFallback(reason);
      if (!this.config.enableLegacyVoxelFallback) {
        throw new Error(reason);
      }
      targetType = 'voxel';
    }

    if (this.activeRuntime && this.activeRuntime.runtimeType === targetType) {
      return this.activeRuntime;
    }

    if (this.activeRuntime) {
      this.activeRuntime.dispose();
      this.activeRuntime = null;
    }

    const factory = this.factories.get(targetType);
    if (!factory) {
      if (targetType !== 'voxel' && this.config.enableLegacyVoxelFallback) {
        const reason = `No factory registered for '${targetType}' runtime; falling back to legacy voxel runtime.`;
        this.recordFallback(reason);
        return this.activateFallbackVoxel();
      }
      throw new Error(`No runtime factory registered for '${targetType}'.`);
    }

    let candidate: IWorldRuntime | null = null;
    try {
      candidate = factory();
      candidate.initialize?.();
      this.activeRuntime = candidate;
      return candidate;
    } catch (err) {
      if (candidate && !candidate.isDisposed) {
        try {
          candidate.dispose();
        } catch {
          // Best-effort cleanup of failed runtime
        }
      }
      if (targetType !== 'voxel' && this.config.enableLegacyVoxelFallback) {
        const msg = err instanceof Error ? err.message : String(err);
        const reason = `Failed to initialize '${targetType}' runtime (${msg}); falling back to legacy voxel runtime.`;
        this.recordFallback(reason);
        return this.activateFallbackVoxel();
      }
      throw err;
    }
  }

  private activateFallbackVoxel(): IWorldRuntime {
    const voxelFactory = this.factories.get('voxel');
    if (!voxelFactory) {
      throw new Error("Legacy fallback failed: no 'voxel' runtime factory registered.");
    }
    const runtime = voxelFactory();
    runtime.initialize?.();
    this.activeRuntime = runtime;
    return runtime;
  }

  private recordFallback(reason: string): void {
    this.lastFallbackReason = reason;
    console.warn(`[WorldRuntimeManager] ${reason}`);
    this.onFallback?.(reason);
  }

  public loadZone(zoneId: string, center?: Vec3): void {
    this.activeRuntime?.loadZone(zoneId, center);
  }

  public unloadZone(zoneId: string): void {
    this.activeRuntime?.unloadZone(zoneId);
  }

  public update(deltaTime: number, playerPosition?: Vec3): void {
    if (this.disposed || !this.activeRuntime) return;
    this.activeRuntime.update(deltaTime, playerPosition);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.activeRuntime) {
      this.activeRuntime.dispose();
      this.activeRuntime = null;
    }
    this.factories.clear();
  }
}
