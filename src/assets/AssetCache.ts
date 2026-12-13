import * as THREE from 'three';

export interface CachedAssetRecord<T> {
  key: string;
  asset: T;
  refCount: number;
  estimatedBytes: number;
  lastAccessedAt: number;
  dispose: (asset: T) => void;
}

export interface AssetCacheStats {
  entryCount: number;
  totalRefs: number;
  totalBytes: number;
  maxMemoryBytes: number;
  hits: number;
  misses: number;
  evictions: number;
  keys: string[];
}

export interface DisposeObject3DOptions {
  disposeGeometries?: boolean;
  disposeMaterials?: boolean;
  disposeTextures?: boolean;
}

/**
 * Traverses a Three.js Object3D subtree and disposes owned geometries, materials,
 * and optional textures cleanly without double-disposing shared references.
 */
export function disposeObject3DResources(
  root: THREE.Object3D,
  options: DisposeObject3DOptions = {}
): void {
  const disposeGeometries = options.disposeGeometries ?? true;
  const disposeMaterials = options.disposeMaterials ?? true;
  const disposeTextures = options.disposeTextures ?? false;

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (disposeGeometries && mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (disposeMaterials && mesh.material) {
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);
        if (disposeTextures) {
          disposeMaterialTextures(mat, disposedTexs);
        }
        mat.dispose();
      }
    }
  });
}

function disposeMaterialTextures(
  material: THREE.Material,
  disposedTexs: Set<THREE.Texture>
): void {
  const std = material as THREE.MeshStandardMaterial;
  const maps: Array<THREE.Texture | null | undefined> = [
    std.map,
    std.normalMap,
    std.roughnessMap,
    std.metalnessMap,
    std.aoMap,
    std.emissiveMap,
    std.bumpMap,
    std.alphaMap,
    std.displacementMap,
  ];
  for (let i = 0; i < maps.length; i++) {
    const tex = maps[i];
    if (tex && !disposedTexs.has(tex)) {
      disposedTexs.add(tex);
      tex.dispose();
    }
  }
}

/**
 * Estimates CPU + GPU buffer memory footprint (in bytes) of a Three.js Object3D hierarchy
 * by deduplicating shared geometries and textures across child meshes.
 */
export function estimateObject3DMemoryBytes(root: THREE.Object3D): {
  cpuBytes: number;
  gpuBytes: number;
} {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenTexs = new Set<THREE.Texture>();
  let cpuBytes = 0;
  let gpuBytes = 0;

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      let geoBytes = 0;
      for (const attr of Object.values(mesh.geometry.attributes)) {
        if (attr && attr.array && typeof attr.array.byteLength === 'number') {
          geoBytes += attr.array.byteLength;
        }
      }
      const index = mesh.geometry.getIndex();
      if (index && index.array && typeof index.array.byteLength === 'number') {
        geoBytes += index.array.byteLength;
      }
      cpuBytes += geoBytes;
      gpuBytes += geoBytes;
    }

    if (mesh.material) {
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const std = mats[i] as THREE.MeshStandardMaterial;
        const maps: Array<THREE.Texture | null | undefined> = [
          std.map,
          std.normalMap,
          std.roughnessMap,
          std.metalnessMap,
          std.aoMap,
          std.emissiveMap,
          std.bumpMap,
          std.alphaMap,
        ];
        for (let m = 0; m < maps.length; m++) {
          const tex = maps[m];
          if (tex && !seenTexs.has(tex)) {
            seenTexs.add(tex);
            const texBytes = estimateTextureMemoryBytes(tex);
            cpuBytes += Math.round(texBytes * 0.25);
            gpuBytes += texBytes;
          }
        }
      }
    }
  });

  return { cpuBytes, gpuBytes };
}

export function estimateTextureMemoryBytes(texture: THREE.Texture): number {
  const img = texture.image as
    | { width?: number; height?: number; data?: ArrayBufferView }
    | undefined;
  if (!img) return 0;
  if (img.data && typeof img.data.byteLength === 'number') {
    return texture.generateMipmaps
      ? Math.round(img.data.byteLength * 1.33)
      : img.data.byteLength;
  }
  const w = typeof img.width === 'number' && img.width > 0 ? img.width : 0;
  const h = typeof img.height === 'number' && img.height > 0 ? img.height : 0;
  if (w === 0 || h === 0) return 0;
  const baseBytes = w * h * 4;
  return texture.generateMipmaps ? Math.round(baseBytes * 1.33) : baseBytes;
}

/**
 * Reference-counted cache with memory tracking, explicit invalidation,
 * hit/miss metrics, and controlled LRU eviction when memory limits are configured.
 */
export class AssetCache<T = unknown> {
  private readonly entries = new Map<string, CachedAssetRecord<T>>();
  private maxMemoryBytes: number;
  private totalBytes = 0;
  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private accessCounter = 0;

  constructor(maxMemoryBytes = 64 * 1024 * 1024) {
    this.maxMemoryBytes = Math.max(0, maxMemoryBytes);
  }

  public setMaxMemoryBytes(bytes: number): void {
    this.maxMemoryBytes = Math.max(0, bytes);
    this.enforceMemoryBudget();
  }

  public getMaxMemoryBytes(): number {
    return this.maxMemoryBytes;
  }

  public getTotalBytes(): number {
    return this.totalBytes;
  }

  public has(key: string): boolean {
    return this.entries.has(key);
  }

  public peek(key: string): T | null {
    return this.entries.get(key)?.asset ?? null;
  }

  public getRefCount(key: string): number {
    return this.entries.get(key)?.refCount ?? 0;
  }

  public acquire(key: string): T | null {
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    this.hits++;
    entry.refCount++;
    entry.lastAccessedAt = ++this.accessCounter;
    return entry.asset;
  }

  public set(
    key: string,
    asset: T,
    dispose: (asset: T) => void,
    initialRefs = 1,
    estimatedBytes = 0
  ): T {
    const safeBytes =
      Number.isFinite(estimatedBytes) && estimatedBytes >= 0
        ? Math.round(estimatedBytes)
        : 0;
    const existing = this.entries.get(key);
    if (existing) {
      if (existing.asset !== asset) {
        existing.dispose(existing.asset);
      }
      this.totalBytes = Math.max(
        0,
        this.totalBytes - existing.estimatedBytes + safeBytes
      );
      existing.asset = asset;
      existing.dispose = dispose;
      existing.refCount = Math.max(0, initialRefs);
      existing.estimatedBytes = safeBytes;
      existing.lastAccessedAt = ++this.accessCounter;
      this.enforceMemoryBudget(key);
      return asset;
    }

    this.entries.set(key, {
      key,
      asset,
      refCount: Math.max(0, initialRefs),
      estimatedBytes: safeBytes,
      lastAccessedAt: ++this.accessCounter,
      dispose,
    });
    this.totalBytes += safeBytes;
    this.enforceMemoryBudget(key);
    return asset;
  }

  /**
   * Decrements reference count for `key`. When `keepWarm` is false (default),
   * disposes and evicts the asset once refCount reaches 0. When `keepWarm` is true,
   * retains the asset at refCount=0 subject to LRU memory eviction.
   */
  public release(key: string, keepWarm = false): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    entry.refCount = Math.max(0, entry.refCount - 1);
    entry.lastAccessedAt = ++this.accessCounter;
    if (entry.refCount === 0 && !keepWarm) {
      this.evictKey(key);
      return true;
    }
    if (entry.refCount === 0 && keepWarm) {
      this.enforceMemoryBudget();
      return !this.entries.has(key);
    }
    return false;
  }

  /**
   * Explicitly invalidates and disposes a cached entry regardless of warm status.
   * Returns true if an entry existed and was invalidated.
   */
  public invalidate(key: string): boolean {
    if (!this.entries.has(key)) return false;
    this.evictKey(key);
    return true;
  }

  /**
   * Evicts all unreferenced (refCount === 0) warm entries to reclaim memory immediately.
   */
  public evictUnused(): number {
    const keys: string[] = [];
    for (const [key, rec] of this.entries.entries()) {
      if (rec.refCount === 0) keys.push(key);
    }
    for (let i = 0; i < keys.length; i++) {
      this.evictKey(keys[i]);
    }
    return keys.length;
  }

  private enforceMemoryBudget(protectKey?: string): void {
    if (this.maxMemoryBytes <= 0 || this.totalBytes <= this.maxMemoryBytes) {
      return;
    }
    const evictable: CachedAssetRecord<T>[] = [];
    for (const rec of this.entries.values()) {
      if (rec.refCount === 0 && rec.key !== protectKey) {
        evictable.push(rec);
      }
    }
    evictable.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

    for (let i = 0; i < evictable.length; i++) {
      if (this.totalBytes <= this.maxMemoryBytes) break;
      this.evictKey(evictable[i].key);
    }
  }

  private evictKey(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.totalBytes = Math.max(0, this.totalBytes - entry.estimatedBytes);
    this.evictions++;
    entry.dispose(entry.asset);
  }

  public getStats(): AssetCacheStats {
    let totalRefs = 0;
    const keys: string[] = [];
    for (const [key, rec] of this.entries.entries()) {
      totalRefs += rec.refCount;
      keys.push(key);
    }
    return {
      entryCount: this.entries.size,
      totalRefs,
      totalBytes: this.totalBytes,
      maxMemoryBytes: this.maxMemoryBytes,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      keys,
    };
  }

  public disposeAll(): void {
    for (const entry of this.entries.values()) {
      entry.dispose(entry.asset);
    }
    this.entries.clear();
    this.totalBytes = 0;
  }
}
