/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AssetCategory,
  AssetRegistry,
  Nova7AssetManifestEntry,
  RegisterOptions,
} from '../../assets/AssetRegistry';
import { AssetQualityProfile } from '../../assets/AssetQualityProfile';
import {
  EnvironmentAssetCategory,
  EnvironmentAssetSpec,
  getEnvironmentAssetSpec,
  listEnvironmentAssetSpecsByCategory,
  NOVA7_ENVIRONMENT_ASSET_SPECS,
} from './EnvironmentAssetConfig';

function mapEnvironmentCategoryToAssetCategory(
  category: EnvironmentAssetCategory
): AssetCategory {
  switch (category) {
    case 'scifi_structure':
      return 'structure';
    case 'environmental_prop':
      return 'prop';
    case 'natural_formation':
    case 'crystal_formation':
    default:
      return 'environment';
  }
}

/**
 * Honest runtime manifest entries for the Stage 2.0C.4.1 bundled procedural GLB
 * environment collection. Never reports a procedural placeholder as a hand-sculpted asset.
 */
export const NOVA7_ENVIRONMENT_MANIFEST_ENTRIES: readonly Nova7AssetManifestEntry[] =
  NOVA7_ENVIRONMENT_ASSET_SPECS.map((spec) => ({
    assetId: spec.id,
    category: mapEnvironmentCategoryToAssetCategory(spec.category),
    isProceduralFallback: false,
    rendererSource: `EnvironmentAssetManager (${spec.glbPath}, ${spec.source} + graceful fallback)`,
  }));

/**
 * Registers all Stage 2.0C.4.1 NOVA-7 environment GLB models into the shared
 * `AssetRegistry` with duplicate-safe options and full provenance metadata.
 */
export function registerNova7EnvironmentAssets(
  registry: AssetRegistry,
  options: RegisterOptions = {}
): number {
  let registered = 0;
  for (let i = 0; i < NOVA7_ENVIRONMENT_ASSET_SPECS.length; i++) {
    const spec = NOVA7_ENVIRONMENT_ASSET_SPECS[i];
    if (registry.hasModel(spec.id) && !options.allowOverwrite) {
      continue;
    }
    registry.registerModel(
      {
        id: spec.id,
        url: spec.glbPath,
        category: mapEnvironmentCategoryToAssetCategory(spec.category),
        type: 'glb',
        version: '1.0.0',
        optional: true,
        preload: false,
        estimatedMemoryBytes: spec.estimatedFileBytes,
        supportedQualityLevels: spec.visibleInQuality,
        castShadow: spec.castShadow,
        receiveShadow: spec.receiveShadow,
        metadata: {
          stage: '2.0C.4.1',
          displayName: spec.displayName,
          source: spec.source,
          environmentCategory: spec.category,
          materialProfile: spec.materialProfile,
          renderMode: spec.renderMode,
          triangleBudget: spec.triangleBudget,
          expectedBounds: { ...spec.expectedBounds },
          collisionMode: spec.collision.mode,
        },
      },
      options
    );
    registered++;
  }
  return registered;
}

/**
 * Lightweight typed facade over the Stage 2.0C.4.1 environment asset specifications
 * synchronized with the shared `AssetRegistry`.
 */
export class EnvironmentAssetRegistry {
  private readonly specs = new Map<string, EnvironmentAssetSpec>();

  constructor(specs: readonly EnvironmentAssetSpec[] = NOVA7_ENVIRONMENT_ASSET_SPECS) {
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      if (this.specs.has(spec.id)) {
        throw new Error(`Duplicate EnvironmentAssetSpec id '${spec.id}'.`);
      }
      this.specs.set(spec.id, spec);
    }
  }

  public syncToAssetRegistry(
    registry: AssetRegistry,
    options: RegisterOptions = {}
  ): number {
    let count = 0;
    for (const spec of this.specs.values()) {
      if (registry.hasModel(spec.id) && !options.allowOverwrite) {
        continue;
      }
      registry.registerModel(
        {
          id: spec.id,
          url: spec.glbPath,
          category: mapEnvironmentCategoryToAssetCategory(spec.category),
          type: 'glb',
          version: '1.0.0',
          optional: true,
          preload: false,
          estimatedMemoryBytes: spec.estimatedFileBytes,
          supportedQualityLevels: spec.visibleInQuality,
          castShadow: spec.castShadow,
          receiveShadow: spec.receiveShadow,
          metadata: {
            stage: '2.0C.4.1',
            displayName: spec.displayName,
            source: spec.source,
            environmentCategory: spec.category,
            materialProfile: spec.materialProfile,
            renderMode: spec.renderMode,
            triangleBudget: spec.triangleBudget,
            expectedBounds: { ...spec.expectedBounds },
            collisionMode: spec.collision.mode,
          },
        },
        options
      );
      count++;
    }
    return count;
  }

  public get(id: string): EnvironmentAssetSpec | null {
    return this.specs.get(id) ?? getEnvironmentAssetSpec(id);
  }

  public has(id: string): boolean {
    return this.specs.has(id);
  }

  public listAll(): EnvironmentAssetSpec[] {
    return Array.from(this.specs.values());
  }

  public listByCategory(
    category: EnvironmentAssetCategory
  ): EnvironmentAssetSpec[] {
    const out: EnvironmentAssetSpec[] = [];
    for (const spec of this.specs.values()) {
      if (spec.category === category) out.push(spec);
    }
    return out.length > 0 ? out : listEnvironmentAssetSpecsByCategory(category);
  }

  public listVisibleForQuality(
    profile: AssetQualityProfile
  ): EnvironmentAssetSpec[] {
    const out: EnvironmentAssetSpec[] = [];
    for (const spec of this.specs.values()) {
      if (spec.visibleInQuality.includes(profile)) {
        out.push(spec);
      }
    }
    return out;
  }

  public getCount(): number {
    return this.specs.size;
  }
}
