import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { AssetCache, estimateTextureMemoryBytes } from './AssetCache';
import { AssetDiagnostics } from './AssetDiagnostics';
import {
  AssetQualityProfile,
  getAssetQualitySettings,
  resolveUrlForQualityProfile,
} from './AssetQualityProfile';
import {
  AssetRegistry,
  TextureAssetEntry,
  TextureUsageRole,
} from './AssetRegistry';

export type SupportedTextureFormat = 'png' | 'jpeg' | 'webp' | 'ktx2' | 'unknown';

export interface TextureLoadOptions {
  id?: string;
  colorSpace?: 'srgb' | 'linear';
  role?: TextureUsageRole;
  repeat?: { x: number; y: number };
  wrapS?: THREE.Wrapping;
  wrapT?: THREE.Wrapping;
  flipY?: boolean;
  generateMipmaps?: boolean;
  minFilter?: THREE.MinificationTextureFilter;
  magFilter?: THREE.MagnificationTextureFilter;
  timeoutMs?: number;
}

export interface TextureManagerStats {
  cachedTextures: number;
  totalRefs: number;
  estimatedGpuBytes: number;
  maxAnisotropy: number;
  ktx2Configured: boolean;
}

export function detectTextureFormat(url: string): SupportedTextureFormat {
  const lower = url.toLowerCase().split('?')[0];
  if (lower.startsWith('data:image/png') || lower.endsWith('.png')) return 'png';
  if (
    lower.startsWith('data:image/jpeg') ||
    lower.startsWith('data:image/jpg') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg')
  ) {
    return 'jpeg';
  }
  if (lower.startsWith('data:image/webp') || lower.endsWith('.webp')) {
    return 'webp';
  }
  if (lower.endsWith('.ktx2')) return 'ktx2';
  return 'unknown';
}

export function resolveTextureColorSpace(
  options: TextureLoadOptions
): 'srgb' | 'linear' {
  if (options.colorSpace) return options.colorSpace;
  switch (options.role) {
    case 'normal':
    case 'roughness':
    case 'metalness':
    case 'ao':
    case 'data':
      return 'linear';
    case 'albedo':
    case 'emissive':
    default:
      return 'srgb';
  }
}

/**
 * Manages asynchronous Three.js texture loading (PNG, JPEG, WebP, and optional KTX2),
 * strict sRGB vs linear data color-space handling, configurable anisotropy and mipmaps,
 * reference-counted caching, memory estimation, and deterministic GPU cleanup.
 */
export class TextureManager {
  private readonly loader: THREE.TextureLoader;
  private readonly cache = new AssetCache<THREE.Texture>();
  private readonly inflight = new Map<string, Promise<THREE.Texture>>();
  private readonly registry: AssetRegistry;
  private readonly diagnostics?: AssetDiagnostics;
  private ktx2Loader: KTX2Loader | null = null;
  private maxAnisotropy: number;
  private qualityProfile: AssetQualityProfile = 'BALANCED';
  private disposed = false;

  constructor(
    registry: AssetRegistry = new AssetRegistry(),
    maxAnisotropy = 4,
    loadingManager?: THREE.LoadingManager,
    diagnostics?: AssetDiagnostics
  ) {
    this.registry = registry;
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    this.loader = new THREE.TextureLoader(loadingManager);
    this.diagnostics = diagnostics;
  }

  /**
   * Configures optional KTX2 GPU-compressed texture transcoding.
   * Only needed when loading `.ktx2` textures.
   */
  public configureKTX2(
    renderer: THREE.WebGLRenderer,
    transcoderPath = '/decoders/basis/'
  ): void {
    if (this.disposed) return;
    if (this.ktx2Loader) {
      this.ktx2Loader.dispose();
    }
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath(transcoderPath);
    ktx2.detectSupport(renderer);
    this.ktx2Loader = ktx2;
  }

  public isKTX2Configured(): boolean {
    return this.ktx2Loader !== null;
  }

  public getKTX2Loader(): KTX2Loader | null {
    return this.ktx2Loader;
  }

  public setQualityProfile(
    profile: AssetQualityProfile,
    hardwareMaxAnisotropy = 8
  ): void {
    this.qualityProfile = profile;
    const settings = getAssetQualitySettings(profile);
    this.setMaxAnisotropy(
      Math.min(settings.maxAnisotropy, Math.max(1, hardwareMaxAnisotropy))
    );
    this.cache.setMaxMemoryBytes(Math.round(settings.maxCacheMemoryBytes * 0.5));
  }

  public setMaxAnisotropy(anisotropy: number): void {
    this.maxAnisotropy = Math.max(1, anisotropy);
    // Live-update anisotropy on already cached textures without reloading
    const stats = this.cache.getStats();
    for (let i = 0; i < stats.keys.length; i++) {
      const tex = this.cache.peek(stats.keys[i]);
      if (tex) {
        tex.anisotropy = this.maxAnisotropy;
        tex.needsUpdate = true;
      }
    }
  }

  public getMaxAnisotropy(): number {
    return this.maxAnisotropy;
  }

  public getCache(): AssetCache<THREE.Texture> {
    return this.cache;
  }

  /**
   * Registers an already-constructed DataTexture or CanvasTexture under shared
   * reference-counted cache ownership (useful for procedural PBR maps and headless tests).
   */
  public registerTextureInstance(
    key: string,
    texture: THREE.Texture,
    options: TextureLoadOptions = {}
  ): THREE.Texture {
    if (this.disposed) {
      throw new Error('Cannot register textures after TextureManager has been disposed.');
    }
    const colorSpace = resolveTextureColorSpace(options);
    this.configureTexture(texture, { ...options, colorSpace });
    const cacheKey = `${key}::${colorSpace}`;
    const memBytes = estimateTextureMemoryBytes(texture);
    this.cache.set(cacheKey, texture, (t) => t.dispose(), 1, memBytes);
    this.diagnostics?.transition(
      options.id ?? key,
      'texture',
      key,
      'CACHED',
      {
        cached: true,
        progress: 1,
        estimatedGpuBytes: memBytes,
        estimatedMemoryBytes: Math.round(memBytes * 0.25),
      }
    );
    return texture;
  }

  public async loadById(id: string): Promise<THREE.Texture> {
    const entry = this.registry.getTexture(id);
    if (!entry) {
      throw new Error(`Texture asset '${id}' is not registered in AssetRegistry.`);
    }
    const { url } = resolveUrlForQualityProfile(
      entry.url,
      this.qualityProfile,
      entry.qualityVariants
    );
    return this.loadFromUrl(url, this.entryToOptions(entry));
  }

  public async loadFromUrl(
    url: string,
    options: TextureLoadOptions = {}
  ): Promise<THREE.Texture> {
    if (this.disposed) {
      throw new Error('Cannot load textures after TextureManager has been disposed.');
    }
    if (!url.trim()) {
      throw new Error('Texture URL must be a non-empty string.');
    }

    const colorSpace = resolveTextureColorSpace(options);
    const cacheKey = `${url}::${colorSpace}`;
    const diagId = options.id ?? cacheKey;

    const cached = this.cache.acquire(cacheKey);
    if (cached) {
      this.diagnostics?.recordCacheHit(diagId, 'texture', url);
      return cached;
    }

    const existingPromise = this.inflight.get(cacheKey);
    if (existingPromise) {
      const tex = await existingPromise;
      this.cache.acquire(cacheKey);
      return tex;
    }

    this.diagnostics?.recordCacheMiss();
    this.diagnostics?.transition(diagId, 'texture', url, 'LOADING', {
      progress: 0,
      error: null,
    });

    const t0 =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const loadPromise = this.fetchTexture(url, { ...options, colorSpace })
      .then((texture) => {
        this.inflight.delete(cacheKey);
        if (this.disposed) {
          texture.dispose();
          throw new Error('TextureManager disposed while texture load was in flight.');
        }
        const elapsed =
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
        const gpuBytes = estimateTextureMemoryBytes(texture);
        const stored = this.cache.set(
          cacheKey,
          texture,
          (t) => t.dispose(),
          1,
          gpuBytes
        );
        this.diagnostics?.transition(diagId, 'texture', url, 'CACHED', {
          cached: true,
          progress: 1,
          loadDurationMs: elapsed,
          estimatedGpuBytes: gpuBytes,
          estimatedMemoryBytes: Math.round(gpuBytes * 0.25),
          error: null,
        });
        return stored;
      })
      .catch((err) => {
        this.inflight.delete(cacheKey);
        const msg = err instanceof Error ? err.message : String(err);
        this.diagnostics?.transition(diagId, 'texture', url, 'FAILED', {
          cached: false,
          error: msg,
        });
        throw err;
      });

    this.inflight.set(cacheKey, loadPromise);
    return loadPromise;
  }

  public release(url: string, colorSpace: 'srgb' | 'linear' = 'srgb'): boolean {
    const key = `${url}::${colorSpace}`;
    const evicted = this.cache.release(key);
    if (evicted) {
      this.diagnostics?.markEvicted(key);
    }
    return evicted;
  }

  public invalidate(
    url: string,
    colorSpace: 'srgb' | 'linear' = 'srgb'
  ): boolean {
    const key = `${url}::${colorSpace}`;
    const invalidated = this.cache.invalidate(key);
    if (invalidated) {
      this.diagnostics?.markEvicted(key);
    }
    return invalidated;
  }

  public getStats(): TextureManagerStats {
    const cacheStats = this.cache.getStats();
    return {
      cachedTextures: cacheStats.entryCount,
      totalRefs: cacheStats.totalRefs,
      estimatedGpuBytes: cacheStats.totalBytes,
      maxAnisotropy: this.maxAnisotropy,
      ktx2Configured: this.ktx2Loader !== null,
    };
  }

  private entryToOptions(entry: TextureAssetEntry): TextureLoadOptions {
    return {
      id: entry.id,
      colorSpace: entry.colorSpace,
      role: entry.role,
      repeat: entry.repeat,
      wrapS: entry.wrapS,
      wrapT: entry.wrapT,
      flipY: entry.flipY,
      generateMipmaps: entry.generateMipmaps,
    };
  }

  private configureTexture(
    texture: THREE.Texture,
    options: TextureLoadOptions & { colorSpace: 'srgb' | 'linear' }
  ): void {
    // Strict PBR color-space policy: sRGB for color/albedo/emissive, NoColorSpace for data maps
    texture.colorSpace =
      options.colorSpace === 'linear'
        ? THREE.NoColorSpace
        : THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAnisotropy;
    if (options.wrapS !== undefined) texture.wrapS = options.wrapS;
    if (options.wrapT !== undefined) texture.wrapT = options.wrapT;
    if (options.repeat) {
      texture.repeat.set(options.repeat.x, options.repeat.y);
    }
    if (options.flipY !== undefined) {
      texture.flipY = options.flipY;
    }
    if (options.generateMipmaps !== undefined) {
      texture.generateMipmaps = options.generateMipmaps;
      if (!options.generateMipmaps && options.minFilter === undefined) {
        texture.minFilter = THREE.LinearFilter;
      }
    }
    if (options.minFilter !== undefined) texture.minFilter = options.minFilter;
    if (options.magFilter !== undefined) texture.magFilter = options.magFilter;
    texture.needsUpdate = true;
  }

  private fetchTexture(
    url: string,
    options: TextureLoadOptions & { colorSpace: 'srgb' | 'linear' }
  ): Promise<THREE.Texture> {
    const format = detectTextureFormat(url);
    if (format === 'ktx2') {
      if (!this.ktx2Loader) {
        return Promise.reject(
          new Error(
            `Cannot load KTX2 texture '${url}': KTX2Loader transcoder is not configured. Call textureManager.configureKTX2(renderer) first.`
          )
        );
      }
      return new Promise<THREE.Texture>((resolve, reject) => {
        this.ktx2Loader!.load(
          url,
          (texture) => {
            this.configureTexture(texture, options);
            resolve(texture);
          },
          undefined,
          (err) => {
            const msg = err instanceof Error ? err.message : String(err);
            reject(new Error(`Failed to load KTX2 texture '${url}': ${msg}`));
          }
        );
      });
    }

    const timeoutMs = options.timeoutMs ?? 15_000;
    return new Promise<THREE.Texture>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(
          new Error(`Timed out loading texture '${url}' after ${timeoutMs}ms.`)
        );
      }, timeoutMs);

      this.loader.load(
        url,
        (texture) => {
          if (settled) {
            texture.dispose();
            return;
          }
          settled = true;
          clearTimeout(timer);
          this.configureTexture(texture, options);
          resolve(texture);
        },
        undefined,
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const msg = err instanceof Error ? err.message : String(err);
          reject(new Error(`Failed to load texture '${url}': ${msg}`));
        }
      );
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.inflight.clear();
    this.cache.disposeAll();
    if (this.ktx2Loader) {
      this.ktx2Loader.dispose();
      this.ktx2Loader = null;
    }
  }
}
