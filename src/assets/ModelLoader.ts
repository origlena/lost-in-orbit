import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  AssetCache,
  disposeObject3DResources,
  estimateObject3DMemoryBytes,
} from './AssetCache';
import { AssetDiagnostics } from './AssetDiagnostics';
import {
  AssetQualityProfile,
  getAssetQualitySettings,
  resolveUrlForQualityProfile,
} from './AssetQualityProfile';
import {
  AssetRegistry,
  AssetTransformSpec,
  ModelAssetEntry,
} from './AssetRegistry';
import { MaterialLibrary } from './MaterialLibrary';
import {
  ModelValidationResult,
  ModelValidationThresholds,
  validateLoadedModel,
} from './ModelValidator';

export interface LoadedModelTemplate {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  isSkinned: boolean;
  validation: ModelValidationResult;
  cpuBytes: number;
  gpuBytes: number;
}

export interface LoadedModelInstance {
  id: string;
  cacheKey: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  bounds: THREE.Box3;
  isSkinned: boolean;
  validation: ModelValidationResult;
  resolvedQualityProfile: AssetQualityProfile;
  dispose: () => void;
}

export interface ModelLoadProgressEvent {
  id: string;
  url: string;
  loaded: number;
  total: number;
  ratio: number; // 0..1
}

export interface ModelLoadOptions {
  id?: string;
  transform?: AssetTransformSpec;
  castShadow?: boolean;
  receiveShadow?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  onProgress?: (event: ModelLoadProgressEvent) => void;
  validationThresholds?: Partial<ModelValidationThresholds>;
  strictValidation?: boolean;
  /** Optional explicit material preset/profile override (never replaces imported materials unless provided). */
  materialOverridePresetId?: string;
  materialOverride?: THREE.Material;
  /** Optional custom fetch function for deterministic tests or custom transports. */
  fetchImpl?: typeof fetch;
  /** Metadata forwarded to ModelValidator. */
  metadata?: Record<string, unknown>;
}

export interface ModelLoaderStats {
  cachedModels: number;
  activeInstances: number;
  cacheHits: number;
  cacheMisses: number;
  cacheEvictions: number;
  estimatedMemoryBytes: number;
  dracoConfigured: boolean;
  ktx2Configured: boolean;
  meshoptConfigured: boolean;
}

const GLB_MAGIC = 0x46546c67; // 'glTF' little-endian

function hasSkinnedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found = true;
    }
  });
  return found;
}

function inspectRequiredExtensions(
  data: ArrayBuffer | string
): ReadonlyArray<string> {
  try {
    let jsonText: string | null = null;
    if (typeof data === 'string') {
      jsonText = data;
    } else if (data.byteLength >= 20) {
      const dv = new DataView(data);
      if (dv.getUint32(0, true) === GLB_MAGIC) {
        const chunkLen = dv.getUint32(12, true);
        const chunkType = dv.getUint32(16, true);
        if (chunkType === 0x4e4f534a && 20 + chunkLen <= data.byteLength) {
          jsonText = new TextDecoder().decode(new Uint8Array(data, 20, chunkLen));
        }
      } else {
        // Could be UTF-8 JSON stored in an ArrayBuffer
        jsonText = new TextDecoder().decode(new Uint8Array(data));
      }
    }
    if (!jsonText) return [];
    const parsed = JSON.parse(jsonText) as {
      extensionsRequired?: unknown;
      extensionsUsed?: unknown;
    };
    const out = new Set<string>();
    if (Array.isArray(parsed.extensionsRequired)) {
      for (const ext of parsed.extensionsRequired) {
        if (typeof ext === 'string') out.add(ext);
      }
    }
    if (Array.isArray(parsed.extensionsUsed)) {
      for (const ext of parsed.extensionsUsed) {
        if (typeof ext === 'string') out.add(ext);
      }
    }
    return Array.from(out);
  } catch {
    return [];
  }
}

function applyTransformAndShadows(
  root: THREE.Group,
  options: ModelLoadOptions,
  qualityProfile: AssetQualityProfile
): void {
  const t = options.transform;
  if (t?.scale !== undefined) {
    if (typeof t.scale === 'number') {
      root.scale.setScalar(t.scale);
    } else {
      root.scale.set(t.scale.x, t.scale.y, t.scale.z);
    }
  }
  if (t?.rotationEuler) {
    root.rotation.set(t.rotationEuler.x, t.rotationEuler.y, t.rotationEuler.z);
  }
  if (t?.positionOffset) {
    root.position.set(
      t.positionOffset.x,
      t.positionOffset.y,
      t.positionOffset.z
    );
  }

  const qualitySettings = getAssetQualitySettings(qualityProfile);
  const castShadow =
    options.castShadow !== undefined
      ? options.castShadow && qualitySettings.castShadows
      : undefined;
  const receiveShadow =
    options.receiveShadow !== undefined
      ? options.receiveShadow && qualitySettings.receiveShadows
      : undefined;

  if (castShadow !== undefined || receiveShadow !== undefined) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (castShadow !== undefined) {
          mesh.castShadow = castShadow;
        }
        if (receiveShadow !== undefined) {
          mesh.receiveShadow = receiveShadow;
        }
      }
    });
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Model load aborted.'));
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error('Model load aborted.'));
    };
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function nowMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

/**
 * Production asynchronous GLB/glTF model loader using Three.js `GLTFLoader` with:
 * - Static cloning (shared geometry/materials) & SkeletonUtils cloning for SkinnedMesh rigs
 * - Progress callbacks, AbortSignal cancellation, timeout protection, and bounded retry
 * - Duplicate concurrent request deduplication
 * - Optional DRACOLoader / KTX2Loader / MeshoptDecoder support with clear diagnostic errors
 * - Load-time ModelValidator audit & AssetDiagnostics lifecycle tracking
 * - Preserved imported materials by default (explicit opt-in override only)
 */
export class ModelLoader {
  private readonly loader: GLTFLoader;
  private readonly registry: AssetRegistry;
  private readonly cache = new AssetCache<LoadedModelTemplate>();
  private readonly inflight = new Map<string, Promise<LoadedModelTemplate>>();
  private readonly materials?: MaterialLibrary;
  private readonly diagnostics?: AssetDiagnostics;
  private dracoLoader: DRACOLoader | null = null;
  private ktx2Configured = false;
  private meshoptConfigured = false;
  private qualityProfile: AssetQualityProfile = 'BALANCED';
  private activeInstances = 0;
  private disposed = false;

  constructor(
    registry: AssetRegistry = new AssetRegistry(),
    loadingManager?: THREE.LoadingManager,
    options: {
      materials?: MaterialLibrary;
      diagnostics?: AssetDiagnostics;
    } = {}
  ) {
    this.registry = registry;
    this.loader = new GLTFLoader(loadingManager);
    this.materials = options.materials;
    this.diagnostics = options.diagnostics;
  }

  /**
   * Configures optional Draco mesh decompression for `.glb`/`.gltf` assets
   * using `KHR_draco_mesh_compression`.
   */
  public configureDraco(decoderPath = '/decoders/draco/'): void {
    if (this.disposed) return;
    if (this.dracoLoader) {
      this.dracoLoader.dispose();
    }
    const draco = new DRACOLoader();
    draco.setDecoderPath(decoderPath);
    this.loader.setDRACOLoader(draco);
    this.dracoLoader = draco;
  }

  /**
   * Configures optional KTX2 compressed texture decoding inside glTF assets.
   */
  public configureKTX2(ktx2Loader: KTX2Loader): void {
    if (this.disposed) return;
    this.loader.setKTX2Loader(ktx2Loader);
    this.ktx2Configured = true;
  }

  /**
   * Enables optional Meshopt decompression (`EXT_meshopt_compression`).
   */
  public configureMeshopt(enabled = true): void {
    if (this.disposed) return;
    if (enabled) {
      this.loader.setMeshoptDecoder(MeshoptDecoder);
      this.meshoptConfigured = true;
    } else {
      this.meshoptConfigured = false;
    }
  }

  public setQualityProfile(profile: AssetQualityProfile): void {
    this.qualityProfile = profile;
    const settings = getAssetQualitySettings(profile);
    this.cache.setMaxMemoryBytes(Math.round(settings.maxCacheMemoryBytes * 0.5));
  }

  public getQualityProfile(): AssetQualityProfile {
    return this.qualityProfile;
  }

  public getCache(): AssetCache<LoadedModelTemplate> {
    return this.cache;
  }

  public getActiveInstanceCount(): number {
    return this.activeInstances;
  }

  public getStats(): ModelLoaderStats {
    const cacheStats = this.cache.getStats();
    return {
      cachedModels: cacheStats.entryCount,
      activeInstances: this.activeInstances,
      cacheHits: cacheStats.hits,
      cacheMisses: cacheStats.misses,
      cacheEvictions: cacheStats.evictions,
      estimatedMemoryBytes: cacheStats.totalBytes,
      dracoConfigured: this.dracoLoader !== null,
      ktx2Configured: this.ktx2Configured,
      meshoptConfigured: this.meshoptConfigured,
    };
  }

  public async loadById(
    id: string,
    overrideOptions: Partial<ModelLoadOptions> = {}
  ): Promise<LoadedModelInstance> {
    const entry = this.registry.getModel(id);
    if (!entry) {
      throw new Error(`Model asset '${id}' is not registered in AssetRegistry.`);
    }
    const resolved = resolveUrlForQualityProfile(
      entry.url,
      this.qualityProfile,
      entry.qualityVariants
    );
    const mergedOptions: ModelLoadOptions = {
      ...this.entryToOptions(entry),
      ...overrideOptions,
      id: overrideOptions.id ?? entry.id,
    };
    return this.loadFromUrlInternal(
      resolved.url,
      mergedOptions,
      resolved.resolvedProfile
    );
  }

  public async loadFromUrl(
    url: string,
    options: ModelLoadOptions = {}
  ): Promise<LoadedModelInstance> {
    return this.loadFromUrlInternal(url, options, this.qualityProfile);
  }

  /**
   * Parses an in-memory `.glb` binary buffer through official `GLTFLoader.parse`,
   * runs validation, caches the resulting template under `cacheKey`, and returns
   * an isolated instance. Ideal for pre-fetched payloads and automated tests.
   */
  public async parseBuffer(
    buffer: ArrayBuffer,
    cacheKey: string,
    options: ModelLoadOptions = {}
  ): Promise<LoadedModelInstance> {
    if (this.disposed) {
      throw new Error('Cannot parse models after ModelLoader has been disposed.');
    }
    if (!cacheKey.trim()) {
      throw new Error('parseBuffer requires a non-empty cacheKey.');
    }
    const diagId = options.id ?? cacheKey;
    const cached = this.cache.acquire(cacheKey);
    if (cached) {
      this.diagnostics?.recordCacheHit(diagId, 'model', cacheKey);
      return this.instantiateTemplate(
        cached,
        cacheKey,
        options,
        this.qualityProfile
      );
    }

    this.diagnostics?.recordCacheMiss();
    this.diagnostics?.transition(diagId, 'model', cacheKey, 'LOADING', {
      progress: 0.5,
      error: null,
    });
    const t0 = nowMs();
    try {
      this.assertDecoderSupport(buffer, cacheKey);
      const gltf = await this.parseGltfData(buffer, '');
      const template = this.validateAndCacheGltf(
        gltf,
        cacheKey,
        diagId,
        t0,
        options
      );
      return this.instantiateTemplate(
        template,
        cacheKey,
        options,
        this.qualityProfile
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.diagnostics?.transition(diagId, 'model', cacheKey, 'FAILED', {
        cached: false,
        error: msg,
      });
      throw err;
    }
  }

  /**
   * Parses an in-memory `.gltf` JSON string or object through `GLTFLoader.parse`.
   */
  public async parseGltfJson(
    gltfJson: string | Record<string, unknown>,
    cacheKey: string,
    options: ModelLoadOptions = {}
  ): Promise<LoadedModelInstance> {
    if (this.disposed) {
      throw new Error('Cannot parse models after ModelLoader has been disposed.');
    }
    const payload =
      typeof gltfJson === 'string' ? gltfJson : JSON.stringify(gltfJson);
    const diagId = options.id ?? cacheKey;
    const cached = this.cache.acquire(cacheKey);
    if (cached) {
      this.diagnostics?.recordCacheHit(diagId, 'model', cacheKey);
      return this.instantiateTemplate(
        cached,
        cacheKey,
        options,
        this.qualityProfile
      );
    }

    this.diagnostics?.recordCacheMiss();
    this.diagnostics?.transition(diagId, 'model', cacheKey, 'LOADING', {
      progress: 0.5,
      error: null,
    });
    const t0 = nowMs();
    try {
      this.assertDecoderSupport(payload, cacheKey);
      const gltf = await this.parseGltfData(payload, '');
      const template = this.validateAndCacheGltf(
        gltf,
        cacheKey,
        diagId,
        t0,
        options
      );
      return this.instantiateTemplate(
        template,
        cacheKey,
        options,
        this.qualityProfile
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.diagnostics?.transition(diagId, 'model', cacheKey, 'FAILED', {
        cached: false,
        error: msg,
      });
      throw err;
    }
  }

  /**
   * Explicitly invalidates a cached model template by URL or registered asset ID.
   */
  public invalidate(urlOrId: string): boolean {
    const entry = this.registry.getModel(urlOrId);
    let invalidated = false;
    if (entry) {
      if (this.cache.invalidate(entry.url)) {
        this.diagnostics?.markEvicted(entry.id);
        invalidated = true;
      }
      if (entry.qualityVariants) {
        for (const variantUrl of Object.values(entry.qualityVariants)) {
          if (variantUrl && this.cache.invalidate(variantUrl)) {
            this.diagnostics?.markEvicted(entry.id);
            invalidated = true;
          }
        }
      }
    }
    if (this.cache.invalidate(urlOrId)) {
      this.diagnostics?.markEvicted(urlOrId);
      invalidated = true;
    }
    return invalidated;
  }

  private async loadFromUrlInternal(
    url: string,
    options: ModelLoadOptions,
    resolvedProfile: AssetQualityProfile
  ): Promise<LoadedModelInstance> {
    if (this.disposed) {
      throw new Error('Cannot load models after ModelLoader has been disposed.');
    }
    if (!url.trim()) {
      throw new Error('Model URL must be a non-empty string.');
    }
    if (options.signal?.aborted) {
      throw new Error(`Model load aborted for '${url}'.`);
    }

    const template = await this.acquireTemplate(url, options);
    if (options.signal?.aborted) {
      this.cache.release(url);
      throw new Error(`Model load aborted for '${url}'.`);
    }
    return this.instantiateTemplate(template, url, options, resolvedProfile);
  }

  private entryToOptions(entry: ModelAssetEntry): ModelLoadOptions {
    return {
      id: entry.id,
      transform: entry.transform,
      castShadow: entry.castShadow,
      receiveShadow: entry.receiveShadow,
      timeoutMs: entry.maxLoadTimeoutMs,
      materialOverridePresetId: entry.materialOverridePresetId,
      metadata: entry.metadata,
    };
  }

  private async acquireTemplate(
    url: string,
    options: ModelLoadOptions
  ): Promise<LoadedModelTemplate> {
    const diagId = options.id ?? url;

    const cached = this.cache.acquire(url);
    if (cached) {
      this.diagnostics?.recordCacheHit(diagId, 'model', url);
      options.onProgress?.({ id: diagId, url, loaded: 1, total: 1, ratio: 1 });
      return cached;
    }

    const existing = this.inflight.get(url);
    if (existing) {
      this.diagnostics?.recordCacheHit(diagId, 'model', url);
      const tpl = await existing;
      this.cache.acquire(url);
      options.onProgress?.({ id: diagId, url, loaded: 1, total: 1, ratio: 1 });
      return tpl;
    }

    this.diagnostics?.recordCacheMiss();
    this.diagnostics?.transition(diagId, 'model', url, 'REQUEST', {
      progress: 0,
      error: null,
    });

    const t0 = nowMs();
    const promise = this.fetchAndParseWithRetry(url, diagId, options)
      .then((gltf) => {
        this.inflight.delete(url);
        return this.validateAndCacheGltf(gltf, url, diagId, t0, options);
      })
      .catch((err) => {
        this.inflight.delete(url);
        const msg = err instanceof Error ? err.message : String(err);
        this.diagnostics?.transition(diagId, 'model', url, 'FAILED', {
          cached: false,
          error: msg,
        });
        throw err;
      });

    this.inflight.set(url, promise);
    return promise;
  }

  private async fetchAndParseWithRetry(
    url: string,
    diagId: string,
    options: ModelLoadOptions
  ): Promise<GLTF> {
    const maxRetries = Math.max(0, options.maxRetries ?? 1);
    const retryDelayMs = Math.max(0, options.retryDelayMs ?? 250);
    const timeoutMs = Math.max(50, options.timeoutMs ?? 20_000);

    let lastError: Error | null = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (options.signal?.aborted) {
        throw new Error(`Model load aborted for '${url}'.`);
      }
      if (attempt > 0) {
        this.diagnostics?.transition(diagId, 'model', url, 'RETRYING', {
          retryCount: attempt,
        });
        await sleepWithAbort(retryDelayMs * attempt, options.signal);
      }

      this.diagnostics?.transition(diagId, 'model', url, 'LOADING', {
        progress: 0,
        retryCount: attempt,
        error: null,
      });

      try {
        return await this.fetchAndParseSingleAttempt(
          url,
          diagId,
          timeoutMs,
          options
        );
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        // Do not retry explicit aborts, validation/format errors, or missing decoder errors
        const msg = lastError.message;
        if (
          options.signal?.aborted ||
          msg.includes('decoder is not configured') ||
          msg.includes('Invalid GLB/glTF') ||
          msg.includes('HTTP 404')
        ) {
          throw lastError;
        }
      }
    }

    throw lastError ?? new Error(`Failed to load model '${url}'.`);
  }

  private async fetchAndParseSingleAttempt(
    url: string,
    diagId: string,
    timeoutMs: number,
    options: ModelLoadOptions
  ): Promise<GLTF> {
    const fetchFn =
      options.fetchImpl ??
      (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

    if (!fetchFn) {
      // Fallback to GLTFLoader.load if fetch is unavailable in host runtime
      return this.loadViaThreeLoader(url, diagId, timeoutMs, options);
    }

    const abortController = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      abortController.abort();
    }, timeoutMs);

    const onExternalAbort = () => abortController.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetchFn(url, { signal: abortController.signal });
      if (!response.ok) {
        throw new Error(
          `Failed to load model '${url}': HTTP ${response.status} ${response.statusText}`.trim()
        );
      }

      const contentLengthHeader = response.headers?.get?.('content-length');
      const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

      let arrayBuffer: ArrayBuffer;
      if (response.body && typeof response.body.getReader === 'function' && options.onProgress) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const ratio =
              totalBytes > 0 ? Math.min(0.95, received / totalBytes) : 0.5;
            this.diagnostics?.transition(diagId, 'model', url, 'LOADING', {
              progress: ratio,
            });
            options.onProgress({
              id: diagId,
              url,
              loaded: received,
              total: totalBytes || received,
              ratio,
            });
          }
        }
        const merged = new Uint8Array(received);
        let offset = 0;
        for (let i = 0; i < chunks.length; i++) {
          merged.set(chunks[i], offset);
          offset += chunks[i].byteLength;
        }
        arrayBuffer = merged.buffer;
      } else {
        arrayBuffer = await response.arrayBuffer();
        options.onProgress?.({
          id: diagId,
          url,
          loaded: arrayBuffer.byteLength,
          total: totalBytes || arrayBuffer.byteLength,
          ratio: 0.9,
        });
      }

      if (arrayBuffer.byteLength === 0) {
        throw new Error(`Invalid GLB/glTF payload for '${url}': empty response.`);
      }

      this.assertDecoderSupport(arrayBuffer, url);
      const resourcePath = url.includes('/')
        ? url.slice(0, url.lastIndexOf('/') + 1)
        : '';
      const gltf = await this.parseGltfData(arrayBuffer, resourcePath);
      options.onProgress?.({
        id: diagId,
        url,
        loaded: arrayBuffer.byteLength,
        total: arrayBuffer.byteLength,
        ratio: 1,
      });
      return gltf;
    } catch (err) {
      if (timedOut) {
        throw new Error(`Timed out loading model '${url}' after ${timeoutMs}ms.`);
      }
      if (options.signal?.aborted) {
        throw new Error(`Model load aborted for '${url}'.`);
      }
      throw err instanceof Error ? err : new Error(String(err));
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  private loadViaThreeLoader(
    url: string,
    diagId: string,
    timeoutMs: number,
    options: ModelLoadOptions
  ): Promise<GLTF> {
    return new Promise<GLTF>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`Timed out loading model '${url}' after ${timeoutMs}ms.`));
      }, timeoutMs);

      this.loader.load(
        url,
        (gltf) => {
          if (settled) {
            if (gltf.scene) {
              disposeObject3DResources(gltf.scene, { disposeTextures: true });
            }
            return;
          }
          settled = true;
          clearTimeout(timer);
          resolve(gltf);
        },
        (evt) => {
          if (settled || !options.onProgress) return;
          const total = evt.total || evt.loaded || 1;
          options.onProgress({
            id: diagId,
            url,
            loaded: evt.loaded,
            total,
            ratio: Math.min(1, evt.loaded / total),
          });
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const msg = err instanceof Error ? err.message : String(err);
          reject(new Error(`Failed to load model '${url}': ${msg}`));
        }
      );
    });
  }

  private assertDecoderSupport(data: ArrayBuffer | string, label: string): void {
    const extensions = inspectRequiredExtensions(data);
    if (
      extensions.includes('KHR_draco_mesh_compression') &&
      !this.dracoLoader
    ) {
      throw new Error(
        `Model '${label}' uses KHR_draco_mesh_compression, but DRACOLoader decoder is not configured. Call modelLoader.configureDraco('/decoders/draco/') first.`
      );
    }
    if (extensions.includes('KHR_texture_basisu') && !this.ktx2Configured) {
      throw new Error(
        `Model '${label}' uses KHR_texture_basisu, but KTX2Loader decoder is not configured. Call modelLoader.configureKTX2(ktx2Loader) first.`
      );
    }
    if (
      extensions.includes('EXT_meshopt_compression') &&
      !this.meshoptConfigured
    ) {
      throw new Error(
        `Model '${label}' uses EXT_meshopt_compression, but MeshoptDecoder decoder is not configured. Call modelLoader.configureMeshopt(true) first.`
      );
    }
  }

  private parseGltfData(
    data: ArrayBuffer | string,
    path: string
  ): Promise<GLTF> {
    // Three.js FileLoader invokes `new ProgressEvent('progress', ...)` when decoding
    // embedded data-URI buffers in .gltf files; browsers provide ProgressEvent natively,
    // while headless Node test runners may not.
    const g = globalThis as unknown as {
      ProgressEvent?: new (type: string, init?: Record<string, unknown>) => unknown;
    };
    if (typeof g.ProgressEvent === 'undefined') {
      g.ProgressEvent = class NodeProgressEvent {
        public readonly type: string;
        public readonly lengthComputable: boolean;
        public readonly loaded: number;
        public readonly total: number;
        constructor(type: string, init: Record<string, unknown> = {}) {
          this.type = type;
          this.lengthComputable = Boolean(init.lengthComputable);
          this.loaded = Number(init.loaded ?? 0);
          this.total = Number(init.total ?? 0);
        }
      };
    }

    return new Promise<GLTF>((resolve, reject) => {
      try {
        this.loader.parse(
          data,
          path,
          (gltf) => resolve(gltf),
          (err) => {
            const msg = err instanceof Error ? err.message : String(err);
            reject(new Error(`Invalid GLB/glTF asset: ${msg}`));
          }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        reject(new Error(`Invalid GLB/glTF asset: ${msg}`));
      }
    });
  }

  private validateAndCacheGltf(
    gltf: GLTF,
    cacheKey: string,
    diagId: string,
    startedAtMs: number,
    options: ModelLoadOptions
  ): LoadedModelTemplate {
    const scene = gltf.scene ?? new THREE.Group();
    const animations = gltf.animations ?? [];

    if (this.disposed) {
      disposeObject3DResources(scene, { disposeTextures: true });
      throw new Error('ModelLoader disposed while model load was in flight.');
    }

    this.diagnostics?.transition(diagId, 'model', cacheKey, 'VALIDATING', {
      progress: 0.95,
    });

    const qualitySettings = getAssetQualitySettings(this.qualityProfile);
    const validation = validateLoadedModel(scene, animations, {
      assetId: diagId,
      metadata: options.metadata,
      thresholds: {
        maxTextureDimension: qualitySettings.maxTextureDimension,
        ...(options.validationThresholds ?? {}),
      },
    });

    if (!validation.valid && (options.strictValidation ?? true)) {
      disposeObject3DResources(scene, { disposeTextures: true });
      throw new Error(
        `Model validation failed for '${diagId}': ${validation.errors.join('; ')}`
      );
    }

    const mem = estimateObject3DMemoryBytes(scene);
    const tpl: LoadedModelTemplate = {
      url: cacheKey,
      scene,
      animations,
      isSkinned: hasSkinnedMesh(scene),
      validation,
      cpuBytes: mem.cpuBytes,
      gpuBytes: mem.gpuBytes,
    };

    const elapsedMs = Math.max(0, nowMs() - startedAtMs);
    const stored = this.cache.set(
      cacheKey,
      tpl,
      (t) => disposeObject3DResources(t.scene, { disposeTextures: true }),
      1,
      mem.cpuBytes + mem.gpuBytes
    );

    this.diagnostics?.transition(diagId, 'model', cacheKey, 'CACHED', {
      cached: true,
      progress: 1,
      loadDurationMs: elapsedMs,
      estimatedMemoryBytes: mem.cpuBytes,
      estimatedGpuBytes: mem.gpuBytes,
      warnings: validation.warnings,
      error: null,
    });

    return stored;
  }

  private instantiateTemplate(
    template: LoadedModelTemplate,
    cacheKey: string,
    options: ModelLoadOptions,
    resolvedProfile: AssetQualityProfile
  ): LoadedModelInstance {
    // Use SkeletonUtils.clone for skinned hierarchies so skeletons/bones remain independent;
    // reuse geometry & compatible materials on static clones to prevent GPU memory duplication.
    const rawClone = template.isSkinned
      ? SkeletonUtils.clone(template.scene)
      : template.scene.clone(true);

    let clonedRoot: THREE.Group;
    if ((rawClone as THREE.Group).isGroup) {
      clonedRoot = rawClone as THREE.Group;
    } else {
      clonedRoot = new THREE.Group();
      clonedRoot.name = template.scene.name || 'ModelInstance';
      clonedRoot.add(rawClone);
    }

    // Preserve imported materials by default; apply override ONLY when explicitly requested.
    if (options.materialOverride) {
      clonedRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = options.materialOverride!;
        }
      });
    } else if (options.materialOverridePresetId && this.materials) {
      this.materials.applyExplicitMaterialOverride(
        clonedRoot,
        options.materialOverridePresetId
      );
    }

    applyTransformAndShadows(clonedRoot, options, resolvedProfile);
    clonedRoot.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(clonedRoot);

    const instanceId = options.id ?? cacheKey;
    this.activeInstances++;
    this.diagnostics?.incrementInstance(instanceId, 'model', cacheKey);

    let instanceDisposed = false;
    return {
      id: instanceId,
      cacheKey,
      scene: clonedRoot,
      animations: template.animations.slice(),
      bounds,
      isSkinned: template.isSkinned,
      validation: template.validation,
      resolvedQualityProfile: resolvedProfile,
      dispose: () => {
        if (instanceDisposed) return;
        instanceDisposed = true;
        clonedRoot.removeFromParent();
        this.activeInstances = Math.max(0, this.activeInstances - 1);
        const evicted = this.cache.release(cacheKey);
        this.diagnostics?.decrementInstance(instanceId, !evicted);
      },
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.inflight.clear();
    this.cache.disposeAll();
    this.activeInstances = 0;
    if (this.dracoLoader) {
      this.dracoLoader.dispose();
      this.dracoLoader = null;
    }
    this.ktx2Configured = false;
    this.meshoptConfigured = false;
  }
}
