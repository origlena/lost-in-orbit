import * as THREE from 'three';
import { AnimationController } from './AnimationController';
import {
  AssetDebugHudState,
  AssetDiagnostics,
  AssetPipelineDiagnosticsSnapshot,
} from './AssetDiagnostics';
import {
  AssetQualityProfile,
  getAssetQualitySettings,
} from './AssetQualityProfile';
import {
  AssetDefinition,
  AssetRegistry,
  createNova7AssetRegistry,
  MaterialPresetEntry,
  ModelAssetEntry,
  RegisterOptions,
  TextureAssetEntry,
} from './AssetRegistry';
import { MaterialLibrary, MaterialProfileName } from './MaterialLibrary';
import {
  LoadedModelInstance,
  ModelLoader,
  ModelLoadOptions,
} from './ModelLoader';
import { TextureLoadOptions, TextureManager } from './TextureManager';

export interface AssetManagerOptions {
  registry?: AssetRegistry;
  qualityProfile?: AssetQualityProfile;
  hardwareMaxAnisotropy?: number;
  loadingManager?: THREE.LoadingManager;
}

export interface OptionalDecoderConfig {
  renderer?: THREE.WebGLRenderer;
  dracoPath?: string;
  basisPath?: string;
  enableDraco?: boolean;
  enableKTX2?: boolean;
  enableMeshopt?: boolean;
}

export interface PreloadProgressReport {
  completed: number;
  total: number;
  succeededIds: string[];
  failedIds: Array<{ id: string; error: string }>;
}

/**
 * Central production coordinator for the LOST IN ORBIT 2.0 3D Asset Pipeline.
 *
 * Owns `AssetRegistry`, `TextureManager`, `MaterialLibrary`, `ModelLoader`,
 * `AssetDiagnostics`, quality profile synchronization, and active `AnimationController`
 * updates with zero per-frame heap allocations.
 */
export class AssetManager {
  public readonly registry: AssetRegistry;
  public readonly diagnostics: AssetDiagnostics;
  public readonly textures: TextureManager;
  public readonly materials: MaterialLibrary;
  public readonly models: ModelLoader;

  private readonly animationControllers: AnimationController[] = [];
  private qualityProfile: AssetQualityProfile;
  private hardwareMaxAnisotropy: number;
  private disposed = false;

  constructor(options: AssetManagerOptions = {}) {
    this.registry = options.registry ?? createNova7AssetRegistry();
    this.diagnostics = new AssetDiagnostics();
    this.qualityProfile = options.qualityProfile ?? 'BALANCED';
    this.hardwareMaxAnisotropy = Math.max(1, options.hardwareMaxAnisotropy ?? 4);

    const profileSettings = getAssetQualitySettings(this.qualityProfile);
    const effectiveAniso = Math.min(
      profileSettings.maxAnisotropy,
      this.hardwareMaxAnisotropy
    );

    this.textures = new TextureManager(
      this.registry,
      effectiveAniso,
      options.loadingManager,
      this.diagnostics
    );
    this.materials = new MaterialLibrary(this.registry, this.textures);
    this.models = new ModelLoader(this.registry, options.loadingManager, {
      materials: this.materials,
      diagnostics: this.diagnostics,
    });

    this.setQualityProfile(this.qualityProfile, this.hardwareMaxAnisotropy);

    // Record any pre-registered definitions in diagnostics
    for (const def of this.registry.listDefinitions()) {
      this.diagnostics.recordRegistered(
        def.id,
        def.type === 'texture' ? 'texture' : 'model',
        def.url
      );
    }
  }

  public registerAsset(
    definition: AssetDefinition,
    options?: RegisterOptions
  ): AssetDefinition {
    const def = this.registry.registerAsset(definition, options);
    this.diagnostics.recordRegistered(
      def.id,
      def.type === 'texture' ? 'texture' : 'model',
      def.url
    );
    return def;
  }

  public registerModel(
    entry: ModelAssetEntry,
    options?: RegisterOptions
  ): AssetDefinition {
    const def = this.registry.registerModel(entry, options);
    this.diagnostics.recordRegistered(def.id, 'model', def.url);
    return def;
  }

  public registerTexture(
    entry: TextureAssetEntry,
    options?: RegisterOptions
  ): AssetDefinition {
    const def = this.registry.registerTexture(entry, options);
    this.diagnostics.recordRegistered(def.id, 'texture', def.url);
    return def;
  }

  public registerMaterialPreset(
    entry: MaterialPresetEntry,
    options?: RegisterOptions
  ): void {
    this.registry.registerMaterialPreset(entry, options);
  }

  public getMaterialProfile(
    profile: MaterialProfileName
  ): THREE.MeshStandardMaterial {
    return this.materials.getOrCreateProfile(profile);
  }

  /**
   * Configures optional Draco, KTX2, and Meshopt decoders without requiring them
   * for standard uncompressed GLB/glTF assets.
   */
  public configureOptionalDecoders(config: OptionalDecoderConfig): void {
    if (this.disposed) return;
    if (config.enableDraco) {
      this.models.configureDraco(config.dracoPath ?? '/decoders/draco/');
    }
    if (config.enableKTX2 && config.renderer) {
      this.textures.configureKTX2(
        config.renderer,
        config.basisPath ?? '/decoders/basis/'
      );
      const ktx2 = this.textures.getKTX2Loader();
      if (ktx2) {
        this.models.configureKTX2(ktx2);
      }
    }
    if (config.enableMeshopt) {
      this.models.configureMeshopt(true);
    }
  }

  public setQualityProfile(
    profile: AssetQualityProfile,
    hardwareMaxAnisotropy?: number
  ): void {
    this.qualityProfile = profile;
    if (hardwareMaxAnisotropy !== undefined && Number.isFinite(hardwareMaxAnisotropy)) {
      this.hardwareMaxAnisotropy = Math.max(1, hardwareMaxAnisotropy);
    }
    this.textures.setQualityProfile(profile, this.hardwareMaxAnisotropy);
    this.models.setQualityProfile(profile);
  }

  public getQualityProfile(): AssetQualityProfile {
    return this.qualityProfile;
  }

  public async loadModel(
    id: string,
    options: Partial<ModelLoadOptions> = {}
  ): Promise<LoadedModelInstance> {
    if (this.disposed) {
      throw new Error('AssetManager has been disposed.');
    }
    return this.models.loadById(id, options);
  }

  /**
   * Non-crashing optional model loader: returns `null` if an optional asset fails
   * to load or is unregistered so gameplay continues cleanly with fallback geometry.
   * Re-throws if the asset is registered as non-optional (`optional: false`).
   */
  public async tryLoadModel(
    id: string,
    options: Partial<ModelLoadOptions> = {}
  ): Promise<LoadedModelInstance | null> {
    if (this.disposed) return null;
    const entry = this.registry.getModel(id);
    if (!entry) {
      return null;
    }
    try {
      return await this.models.loadById(id, options);
    } catch (err) {
      if (entry.optional) {
        return null;
      }
      throw err;
    }
  }

  public async loadModelFromUrl(
    url: string,
    options: ModelLoadOptions = {}
  ): Promise<LoadedModelInstance> {
    if (this.disposed) {
      throw new Error('AssetManager has been disposed.');
    }
    return this.models.loadFromUrl(url, options);
  }

  public async loadTexture(id: string): Promise<THREE.Texture> {
    if (this.disposed) {
      throw new Error('AssetManager has been disposed.');
    }
    return this.textures.loadById(id);
  }

  public async loadTextureFromUrl(
    url: string,
    options: TextureLoadOptions = {}
  ): Promise<THREE.Texture> {
    if (this.disposed) {
      throw new Error('AssetManager has been disposed.');
    }
    return this.textures.loadFromUrl(url, options);
  }

  /**
   * Preloads all assets flagged with `preload: true` in `AssetRegistry` asynchronously.
   * Failed optional assets are recorded in `failedIds` without aborting preload.
   */
  public async preloadRegisteredAssets(
    onProgress?: (report: PreloadProgressReport) => void
  ): Promise<PreloadProgressReport> {
    const defs = this.registry.getPreloadDefinitions();
    const report: PreloadProgressReport = {
      completed: 0,
      total: defs.length,
      succeededIds: [],
      failedIds: [],
    };
    if (defs.length === 0) {
      onProgress?.(report);
      return report;
    }

    await Promise.all(
      defs.map(async (def) => {
        try {
          if (def.type === 'texture') {
            await this.textures.loadById(def.id);
          } else {
            const inst = await this.models.loadById(def.id);
            // Keep template warm in cache by releasing instance onto warm cache?
            // Keep ref held by disposing the temporary preload instance only if
            // we want zero active instances; keep warm by peeking before release.
            inst.dispose();
          }
          report.succeededIds.push(def.id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          report.failedIds.push({ id: def.id, error: msg });
        } finally {
          report.completed++;
          onProgress?.({
            completed: report.completed,
            total: report.total,
            succeededIds: report.succeededIds.slice(),
            failedIds: report.failedIds.slice(),
          });
        }
      })
    );

    return report;
  }

  /**
   * Creates and registers an `AnimationController` bound to a loaded model instance
   * so it advances automatically during `assetManager.update(dt)`.
   */
  public createAnimationController(
    instance: LoadedModelInstance
  ): AnimationController {
    const controller = new AnimationController(
      instance.scene,
      instance.animations
    );
    this.animationControllers.push(controller);
    return controller;
  }

  public removeAnimationController(controller: AnimationController): void {
    const idx = this.animationControllers.indexOf(controller);
    if (idx !== -1) {
      this.animationControllers.splice(idx, 1);
    }
    controller.dispose();
  }

  /**
   * Per-frame update hook called from `GameEngine`. Advances active animation
   * mixers and prunes disposed controllers with zero per-frame allocations.
   */
  public update(deltaTime: number): void {
    if (this.disposed || !Number.isFinite(deltaTime) || deltaTime <= 0) return;
    for (let i = this.animationControllers.length - 1; i >= 0; i--) {
      const ctrl = this.animationControllers[i];
      if (ctrl.isDisposed()) {
        this.animationControllers.splice(i, 1);
        continue;
      }
      ctrl.update(deltaTime);
    }
  }

  public getDiagnosticsSnapshot(): AssetPipelineDiagnosticsSnapshot {
    const texStats = this.textures.getStats();
    return this.diagnostics.getSnapshot({
      qualityProfile: this.qualityProfile,
      totalRegistered: this.registry.getTotalRegisteredCount(),
      textureCount: texStats.cachedTextures,
      materialCount: this.materials.getCount(),
      activeAnimationControllers: this.animationControllers.length,
    });
  }

  public getDebugHudState(enabled: boolean): AssetDebugHudState {
    return this.diagnostics.toHudState(enabled, this.getDiagnosticsSnapshot());
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = 0; i < this.animationControllers.length; i++) {
      this.animationControllers[i].dispose();
    }
    this.animationControllers.length = 0;
    this.models.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.diagnostics.clear();
  }
}
