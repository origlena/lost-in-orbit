/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { AssetQualityProfile } from '../../assets/AssetQualityProfile';
import { EnvironmentAssetCategory } from './EnvironmentAssetConfig';

export interface EnvironmentAssetRuntimeEntry {
  assetId: string;
  category: EnvironmentAssetCategory;
  state: 'idle' | 'loading' | 'loaded' | 'fallback';
  loadDurationMs: number;
  instanceCount: number;
  triangleCount: number;
  usingFallback: boolean;
  lastError: string | null;
}

export interface EnvironmentDiagnosticsSnapshot {
  qualityProfile: AssetQualityProfile;
  activeChunkCount: number;
  totalInstances: number;
  visibleInstances: number;
  culledInstances: number;
  instancedBatchCount: number;
  instancedInstanceCount: number;
  clonedInstanceCount: number;
  colliderCount: number;
  loadedAssetCount: number;
  loadingAssetCount: number;
  failedAssetCount: number;
  fallbackInstanceCount: number;
  /** Cache hits/misses reported by shared AssetManager ModelLoader. */
  cacheHits: number;
  cacheMisses: number;
  /** Estimated geometry memory in bytes (clearly an estimate, not a driver query). */
  estimatedGeometryMemoryBytes: number;
  /** Estimated procedural detail texture memory in bytes (clearly an estimate). */
  estimatedTextureMemoryBytes: number;
  /** Actual WebGL renderer draw calls when renderer.info is provided; null in headless mode. */
  actualRendererDrawCalls: number | null;
  /** Actual WebGL renderer rendered triangles when renderer.info is provided; null in headless mode. */
  actualRendererTriangles: number | null;
  averageLoadDurationMs: number;
  perAsset: EnvironmentAssetRuntimeEntry[];
}

export function estimateGeometryBytes(geometry: THREE.BufferGeometry): number {
  let bytes = 0;
  for (const attr of Object.values(geometry.attributes)) {
    if (attr && attr.array) {
      bytes += attr.array.byteLength;
    }
  }
  const index = geometry.getIndex();
  if (index && index.array) {
    bytes += index.array.byteLength;
  }
  return bytes;
}
