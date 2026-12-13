import * as THREE from 'three';
import { AssetQualityProfile } from './AssetQualityProfile';
import {
  NOVA7_ENVIRONMENT_MANIFEST_ENTRIES,
  registerNova7EnvironmentAssets,
} from '../world/environment/EnvironmentAssetRegistry';

export interface AssetTransformSpec {
  scale?: number | { x: number; y: number; z: number };
  rotationEuler?: { x: number; y: number; z: number };
  positionOffset?: { x: number; y: number; z: number };
}

export type AssetCategory =
  | 'character'
  | 'creature'
  | 'environment'
  | 'structure'
  | 'vehicle'
  | 'prop'
  | 'effect'
  | 'interface'
  // Legacy Stage 2.0A categories retained for backward compatibility
  | 'flora'
  | 'ship';

export type ModelAssetCategory = AssetCategory;

export type AssetResourceType = 'glb' | 'gltf' | 'texture' | 'material';

export type TextureUsageRole =
  | 'albedo'
  | 'normal'
  | 'roughness'
  | 'metalness'
  | 'ao'
  | 'emissive'
  | 'data';

export interface AssetDefinition {
  id: string;
  url: string;
  type: AssetResourceType;
  category: AssetCategory;
  version: string;
  optional: boolean;
  preload: boolean;
  estimatedMemoryBytes: number;
  supportedQualityLevels: ReadonlyArray<AssetQualityProfile>;
  qualityVariants?: Partial<Record<AssetQualityProfile, string>>;
  metadata: Record<string, unknown>;
}

export interface ModelAssetEntry {
  id: string;
  url: string;
  category: ModelAssetCategory;
  type?: 'glb' | 'gltf';
  version?: string;
  optional?: boolean;
  preload?: boolean;
  estimatedMemoryBytes?: number;
  supportedQualityLevels?: ReadonlyArray<AssetQualityProfile>;
  qualityVariants?: Partial<Record<AssetQualityProfile, string>>;
  metadata?: Record<string, unknown>;
  transform?: AssetTransformSpec;
  castShadow?: boolean;
  receiveShadow?: boolean;
  maxLoadTimeoutMs?: number;
  /** Only overrides imported GLB/GLTF materials when explicitly specified. */
  materialOverridePresetId?: string;
}

export interface TextureAssetEntry {
  id: string;
  url: string;
  colorSpace: 'srgb' | 'linear';
  role?: TextureUsageRole;
  category?: AssetCategory;
  version?: string;
  optional?: boolean;
  preload?: boolean;
  estimatedMemoryBytes?: number;
  supportedQualityLevels?: ReadonlyArray<AssetQualityProfile>;
  qualityVariants?: Partial<Record<AssetQualityProfile, string>>;
  metadata?: Record<string, unknown>;
  repeat?: { x: number; y: number };
  wrapS?: THREE.Wrapping;
  wrapT?: THREE.Wrapping;
  flipY?: boolean;
  generateMipmaps?: boolean;
}

export interface MaterialPresetEntry {
  id: string;
  color: number;
  roughness: number;
  metalness: number;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
  mapTextureId?: string;
  normalTextureId?: string;
  roughnessTextureId?: string;
  metalnessTextureId?: string;
  aoTextureId?: string;
  emissiveTextureId?: string;
  flatShading?: boolean;
}

export interface RegisterOptions {
  /** Must be explicitly true to replace an existing registration with the same ID. */
  allowOverwrite?: boolean;
}

const VALID_CATEGORIES = new Set<string>([
  'character',
  'creature',
  'environment',
  'structure',
  'vehicle',
  'prop',
  'effect',
  'interface',
  'flora',
  'ship',
]);

const DEFAULT_SUPPORTED_QUALITIES: ReadonlyArray<AssetQualityProfile> = [
  'MOBILE',
  'BALANCED',
  'QUALITY',
];

function validateTransformSpec(transform?: AssetTransformSpec): void {
  if (!transform) return;
  if (transform.scale !== undefined) {
    if (typeof transform.scale === 'number') {
      if (!Number.isFinite(transform.scale) || transform.scale <= 0) {
        throw new Error('Asset transform scale must be a finite positive number.');
      }
    } else if (
      !Number.isFinite(transform.scale.x) ||
      !Number.isFinite(transform.scale.y) ||
      !Number.isFinite(transform.scale.z) ||
      transform.scale.x <= 0 ||
      transform.scale.y <= 0 ||
      transform.scale.z <= 0
    ) {
      throw new Error('Asset transform vector scale must contain finite positive values.');
    }
  }
  if (transform.rotationEuler) {
    const r = transform.rotationEuler;
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.z)) {
      throw new Error('Asset transform rotationEuler must contain finite numbers.');
    }
  }
  if (transform.positionOffset) {
    const p = transform.positionOffset;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      throw new Error('Asset transform positionOffset must contain finite numbers.');
    }
  }
}

function validateCommonMetadata(params: {
  id: string;
  url?: string;
  requireUrl?: boolean;
  category?: string;
  version?: string;
  estimatedMemoryBytes?: number;
  supportedQualityLevels?: ReadonlyArray<AssetQualityProfile>;
}): void {
  if (typeof params.id !== 'string' || !params.id.trim()) {
    throw new Error('Asset registration requires a non-empty string id.');
  }
  if (params.requireUrl && (typeof params.url !== 'string' || !params.url.trim())) {
    throw new Error(`Asset '${params.id}' requires a non-empty url.`);
  }
  if (params.category !== undefined && !VALID_CATEGORIES.has(params.category)) {
    throw new Error(
      `Asset '${params.id}' has unsupported category '${params.category}'.`
    );
  }
  if (
    params.version !== undefined &&
    (typeof params.version !== 'string' || !params.version.trim())
  ) {
    throw new Error(`Asset '${params.id}' version must be a non-empty string.`);
  }
  if (
    params.estimatedMemoryBytes !== undefined &&
    (!Number.isFinite(params.estimatedMemoryBytes) ||
      params.estimatedMemoryBytes < 0)
  ) {
    throw new Error(
      `Asset '${params.id}' estimatedMemoryBytes must be a non-negative finite number.`
    );
  }
  if (
    params.supportedQualityLevels !== undefined &&
    params.supportedQualityLevels.length === 0
  ) {
    throw new Error(
      `Asset '${params.id}' supportedQualityLevels cannot be empty.`
    );
  }
}

function inferModelType(url: string, explicit?: 'glb' | 'gltf'): 'glb' | 'gltf' {
  if (explicit) return explicit;
  return url.toLowerCase().includes('.gltf') ? 'gltf' : 'glb';
}

/**
 * Strongly typed asset manifest registry for 3D models (GLB/glTF), PBR textures,
 * and stylized material presets. Enforces unique stable IDs, duplicate protection,
 * metadata validation, optional asset flags, and unified AssetDefinition lookup.
 */
export class AssetRegistry {
  private readonly models = new Map<string, ModelAssetEntry>();
  private readonly textures = new Map<string, TextureAssetEntry>();
  private readonly materials = new Map<string, MaterialPresetEntry>();
  private readonly definitions = new Map<string, AssetDefinition>();

  public registerModel(
    entry: ModelAssetEntry,
    options: RegisterOptions = {}
  ): AssetDefinition {
    if (!entry.id.trim() || !entry.url.trim()) {
      throw new Error('ModelAssetEntry requires non-empty id and url.');
    }
    validateCommonMetadata({
      id: entry.id,
      url: entry.url,
      requireUrl: true,
      category: entry.category,
      version: entry.version,
      estimatedMemoryBytes: entry.estimatedMemoryBytes,
      supportedQualityLevels: entry.supportedQualityLevels,
    });
    validateTransformSpec(entry.transform);

    if (this.models.has(entry.id) && !options.allowOverwrite) {
      throw new Error(
        `Duplicate model asset registration rejected for id '${entry.id}'.`
      );
    }

    const normalized: ModelAssetEntry = {
      ...entry,
      type: inferModelType(entry.url, entry.type),
      version: entry.version ?? '1.0.0',
      optional: Boolean(entry.optional),
      preload: Boolean(entry.preload),
      estimatedMemoryBytes: entry.estimatedMemoryBytes ?? 0,
      supportedQualityLevels: entry.supportedQualityLevels
        ? [...entry.supportedQualityLevels]
        : [...DEFAULT_SUPPORTED_QUALITIES],
      qualityVariants: entry.qualityVariants
        ? { ...entry.qualityVariants }
        : undefined,
      metadata: entry.metadata ? { ...entry.metadata } : {},
      transform: entry.transform
        ? {
            scale:
              typeof entry.transform.scale === 'object'
                ? { ...entry.transform.scale }
                : entry.transform.scale,
            rotationEuler: entry.transform.rotationEuler
              ? { ...entry.transform.rotationEuler }
              : undefined,
            positionOffset: entry.transform.positionOffset
              ? { ...entry.transform.positionOffset }
              : undefined,
          }
        : undefined,
    };

    this.models.set(entry.id, normalized);

    const def: AssetDefinition = {
      id: normalized.id,
      url: normalized.url,
      type: normalized.type!,
      category: normalized.category,
      version: normalized.version!,
      optional: Boolean(normalized.optional),
      preload: Boolean(normalized.preload),
      estimatedMemoryBytes: normalized.estimatedMemoryBytes ?? 0,
      supportedQualityLevels: normalized.supportedQualityLevels!,
      qualityVariants: normalized.qualityVariants,
      metadata: normalized.metadata!,
    };
    this.definitions.set(entry.id, def);
    return def;
  }

  public registerTexture(
    entry: TextureAssetEntry,
    options: RegisterOptions = {}
  ): AssetDefinition {
    if (!entry.id.trim() || !entry.url.trim()) {
      throw new Error('TextureAssetEntry requires non-empty id and url.');
    }
    validateCommonMetadata({
      id: entry.id,
      url: entry.url,
      requireUrl: true,
      category: entry.category ?? 'environment',
      version: entry.version,
      estimatedMemoryBytes: entry.estimatedMemoryBytes,
      supportedQualityLevels: entry.supportedQualityLevels,
    });

    if (this.textures.has(entry.id) && !options.allowOverwrite) {
      throw new Error(
        `Duplicate texture asset registration rejected for id '${entry.id}'.`
      );
    }

    const normalized: TextureAssetEntry = {
      ...entry,
      category: entry.category ?? 'environment',
      version: entry.version ?? '1.0.0',
      optional: Boolean(entry.optional),
      preload: Boolean(entry.preload),
      estimatedMemoryBytes: entry.estimatedMemoryBytes ?? 0,
      supportedQualityLevels: entry.supportedQualityLevels
        ? [...entry.supportedQualityLevels]
        : [...DEFAULT_SUPPORTED_QUALITIES],
      qualityVariants: entry.qualityVariants
        ? { ...entry.qualityVariants }
        : undefined,
      metadata: entry.metadata ? { ...entry.metadata } : {},
      repeat: entry.repeat ? { ...entry.repeat } : undefined,
    };

    this.textures.set(entry.id, normalized);

    const def: AssetDefinition = {
      id: normalized.id,
      url: normalized.url,
      type: 'texture',
      category: normalized.category!,
      version: normalized.version!,
      optional: Boolean(normalized.optional),
      preload: Boolean(normalized.preload),
      estimatedMemoryBytes: normalized.estimatedMemoryBytes ?? 0,
      supportedQualityLevels: normalized.supportedQualityLevels!,
      qualityVariants: normalized.qualityVariants,
      metadata: normalized.metadata!,
    };
    this.definitions.set(entry.id, def);
    return def;
  }

  public registerMaterialPreset(
    entry: MaterialPresetEntry,
    options: RegisterOptions = {}
  ): void {
    if (!entry.id.trim()) {
      throw new Error('MaterialPresetEntry requires a non-empty id.');
    }
    if (!Number.isFinite(entry.roughness) || entry.roughness < 0 || entry.roughness > 1) {
      throw new Error(`MaterialPresetEntry '${entry.id}' roughness must be within [0, 1].`);
    }
    if (!Number.isFinite(entry.metalness) || entry.metalness < 0 || entry.metalness > 1) {
      throw new Error(`MaterialPresetEntry '${entry.id}' metalness must be within [0, 1].`);
    }
    if (this.materials.has(entry.id) && !options.allowOverwrite) {
      throw new Error(
        `Duplicate material preset registration rejected for id '${entry.id}'.`
      );
    }
    this.materials.set(entry.id, { ...entry });
  }

  /**
   * Registers a unified AssetDefinition (model or texture) with full validation.
   */
  public registerAsset(
    definition: AssetDefinition,
    options: RegisterOptions = {}
  ): AssetDefinition {
    if (definition.type === 'texture') {
      const role = definition.metadata?.role as TextureUsageRole | undefined;
      const colorSpace: 'srgb' | 'linear' =
        role === 'normal' ||
        role === 'roughness' ||
        role === 'metalness' ||
        role === 'ao' ||
        role === 'data'
          ? 'linear'
          : 'srgb';
      return this.registerTexture(
        {
          id: definition.id,
          url: definition.url,
          colorSpace,
          role,
          category: definition.category,
          version: definition.version,
          optional: definition.optional,
          preload: definition.preload,
          estimatedMemoryBytes: definition.estimatedMemoryBytes,
          supportedQualityLevels: definition.supportedQualityLevels,
          qualityVariants: definition.qualityVariants,
          metadata: definition.metadata,
        },
        options
      );
    }

    if (definition.type === 'glb' || definition.type === 'gltf') {
      return this.registerModel(
        {
          id: definition.id,
          url: definition.url,
          type: definition.type,
          category: definition.category,
          version: definition.version,
          optional: definition.optional,
          preload: definition.preload,
          estimatedMemoryBytes: definition.estimatedMemoryBytes,
          supportedQualityLevels: definition.supportedQualityLevels,
          qualityVariants: definition.qualityVariants,
          metadata: definition.metadata,
        },
        options
      );
    }

    throw new Error(
      `Unsupported AssetDefinition type '${definition.type}' for '${definition.id}'.`
    );
  }

  public getDefinition(id: string): AssetDefinition | null {
    return this.definitions.get(id) ?? null;
  }

  public getModel(id: string): ModelAssetEntry | null {
    return this.models.get(id) ?? null;
  }

  public requireModel(id: string): ModelAssetEntry {
    const entry = this.models.get(id);
    if (!entry) {
      throw new Error(`Model asset '${id}' is not registered in AssetRegistry.`);
    }
    return entry;
  }

  public getTexture(id: string): TextureAssetEntry | null {
    return this.textures.get(id) ?? null;
  }

  public requireTexture(id: string): TextureAssetEntry {
    const entry = this.textures.get(id);
    if (!entry) {
      throw new Error(`Texture asset '${id}' is not registered in AssetRegistry.`);
    }
    return entry;
  }

  public getMaterialPreset(id: string): MaterialPresetEntry | null {
    return this.materials.get(id) ?? null;
  }

  public hasAsset(id: string): boolean {
    return this.definitions.has(id);
  }

  public hasModel(id: string): boolean {
    return this.models.has(id);
  }

  public hasTexture(id: string): boolean {
    return this.textures.has(id);
  }

  public isOptional(id: string): boolean {
    return Boolean(this.definitions.get(id)?.optional);
  }

  public getPreloadDefinitions(): ReadonlyArray<AssetDefinition> {
    const list: AssetDefinition[] = [];
    for (const def of this.definitions.values()) {
      if (def.preload) list.push(def);
    }
    return list;
  }

  public findMissingIds(requiredIds: ReadonlyArray<string>): string[] {
    const missing: string[] = [];
    for (let i = 0; i < requiredIds.length; i++) {
      if (!this.definitions.has(requiredIds[i])) {
        missing.push(requiredIds[i]);
      }
    }
    return missing;
  }

  public listDefinitions(): ReadonlyArray<AssetDefinition> {
    return Array.from(this.definitions.values());
  }

  public listModels(): ReadonlyArray<ModelAssetEntry> {
    return Array.from(this.models.values());
  }

  public listTextures(): ReadonlyArray<TextureAssetEntry> {
    return Array.from(this.textures.values());
  }

  public listMaterialPresets(): ReadonlyArray<MaterialPresetEntry> {
    return Array.from(this.materials.values());
  }

  public getTotalRegisteredCount(): number {
    return this.definitions.size + this.materials.size;
  }

  public clear(): void {
    this.models.clear();
    this.textures.clear();
    this.materials.clear();
    this.definitions.clear();
  }
}

export const NOVA7_DEFAULT_MATERIAL_PRESETS: readonly MaterialPresetEntry[] = [
  {
    id: 'nova7_glacial_snow',
    color: 0xdbeafe,
    roughness: 0.84,
    metalness: 0.04,
  },
  {
    id: 'nova7_cryo_basalt',
    color: 0x2b3446,
    roughness: 0.88,
    metalness: 0.14,
  },
  {
    id: 'nova7_aether_crystal',
    color: 0x38bdf8,
    roughness: 0.18,
    metalness: 0.22,
    emissive: 0x0891b2,
    emissiveIntensity: 1.05,
  },
  {
    id: 'nova7_titanium_hull',
    color: 0xd5dfe8,
    roughness: 0.42,
    metalness: 0.65,
  },
  {
    id: 'nova7_ancient_obsidian',
    color: 0x18172e,
    roughness: 0.25,
    metalness: 0.48,
    emissive: 0x3b0764,
    emissiveIntensity: 0.35,
  },
];

export interface Nova7AssetManifestEntry {
  assetId: string;
  category: ModelAssetCategory;
  isProceduralFallback: boolean;
  rendererSource: string;
}

export const NOVA7_RUNTIME_ASSET_MANIFEST: readonly Nova7AssetManifestEntry[] = [
  { assetId: 'astronaut_nova7', category: 'character', isProceduralFallback: false, rendererSource: 'AstronautCharacter (/assets/characters/astronaut_nova7.glb + procedural fallback)' },
  { assetId: 'first_person_eva_hands', category: 'character', isProceduralFallback: true, rendererSource: 'FirstPersonHandsRig' },
  { assetId: 'landing_pod_craft', category: 'vehicle', isProceduralFallback: true, rendererSource: 'LandingPodProp' },
  { assetId: 'damaged_spacecraft_aethelgard', category: 'vehicle', isProceduralFallback: true, rendererSource: 'DamagedSpacecraftProp' },
  { assetId: 'silent_outpost_04', category: 'structure', isProceduralFallback: true, rendererSource: 'SilentOutpostProp' },
  { assetId: 'subglacial_research_complex', category: 'structure', isProceduralFallback: true, rendererSource: 'SubglacialComplexProp' },
  { assetId: 'frozen_cavern_3d', category: 'environment', isProceduralFallback: true, rendererSource: 'SubglacialCavernBuilder' },
  { assetId: 'nova7_facility_landmarks', category: 'structure', isProceduralFallback: true, rendererSource: 'Nova7LandmarksProp' },
  { assetId: 'resource_node_kit', category: 'prop', isProceduralFallback: true, rendererSource: 'ResourceNodeManager' },
  { assetId: 'modular_base_kit', category: 'structure', isProceduralFallback: true, rendererSource: 'BaseStructureRenderer' },
  { assetId: 'creature_glimmer', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_glimmer.glb + procedural fallback)' },
  { assetId: 'creature_frost_crawler', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_frost_crawler.glb + procedural fallback)' },
  { assetId: 'creature_echo_stalker', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_echo_stalker.glb + procedural fallback)' },
  { assetId: 'creature_crystal_guardian', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_crystal_guardian.glb + procedural fallback)' },
  { assetId: 'creature_aether_drifter', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_aether_drifter.glb + procedural fallback)' },
  { assetId: 'creature_burrower', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_burrower.glb + procedural fallback)' },
  { assetId: 'creature_sky_ray', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_sky_ray.glb + procedural fallback)' },
  { assetId: 'creature_the_ancient', category: 'creature', isProceduralFallback: false, rendererSource: 'CreatureRenderer (/assets/creatures/creature_the_ancient.glb + procedural fallback)' },
  ...NOVA7_ENVIRONMENT_MANIFEST_ENTRIES,
];

const NOVA7_CREATURE_MODEL_ENTRIES: ReadonlyArray<{
  id: string;
  url: string;
  bytes: number;
  species: string;
  bones: number;
  clips: number;
}> = [
  { id: 'creature_glimmer', url: '/assets/creatures/creature_glimmer.glb', bytes: 123_992, species: 'glimmer', bones: 8, clips: 4 },
  { id: 'creature_frost_crawler', url: '/assets/creatures/creature_frost_crawler.glb', bytes: 318_344, species: 'frost_crawler', bones: 17, clips: 6 },
  { id: 'creature_echo_stalker', url: '/assets/creatures/creature_echo_stalker.glb', bytes: 284_072, species: 'echo_stalker', bones: 14, clips: 5 },
  { id: 'creature_crystal_guardian', url: '/assets/creatures/creature_crystal_guardian.glb', bytes: 184_292, species: 'crystal_guardian', bones: 13, clips: 6 },
  { id: 'creature_aether_drifter', url: '/assets/creatures/creature_aether_drifter.glb', bytes: 199_056, species: 'aether_drifter', bones: 12, clips: 4 },
  { id: 'creature_burrower', url: '/assets/creatures/creature_burrower.glb', bytes: 179_532, species: 'burrower', bones: 11, clips: 5 },
  { id: 'creature_sky_ray', url: '/assets/creatures/creature_sky_ray.glb', bytes: 124_176, species: 'sky_ray', bones: 12, clips: 5 },
  { id: 'creature_the_ancient', url: '/assets/creatures/creature_the_ancient.glb', bytes: 412_492, species: 'the_ancient', bones: 14, clips: 5 },
];

export function createNova7AssetRegistry(): AssetRegistry {
  const registry = new AssetRegistry();
  for (const preset of NOVA7_DEFAULT_MATERIAL_PRESETS) {
    registry.registerMaterialPreset(preset);
  }
  registry.registerModel({
    id: 'astronaut_nova7',
    url: '/assets/characters/astronaut_nova7.glb',
    category: 'character',
    type: 'glb',
    version: '1.0.0',
    optional: true,
    preload: false,
    estimatedMemoryBytes: 1_724_304,
    castShadow: true,
    receiveShadow: true,
    metadata: {
      author: 'NOVA-7 Character System',
      stage: '2.0C.2',
      targetHeightMeters: 1.76,
      skeleton: 'humanoid-20-bone',
    },
  });
  for (const creature of NOVA7_CREATURE_MODEL_ENTRIES) {
    registry.registerModel({
      id: creature.id,
      url: creature.url,
      category: 'creature',
      type: 'glb',
      version: '1.0.0',
      optional: true,
      preload: false,
      estimatedMemoryBytes: creature.bytes,
      castShadow: true,
      receiveShadow: true,
      metadata: {
        author: 'NOVA-7 Xenobiology Visual System',
        stage: '2.0C.3',
        speciesId: creature.species,
        boneCount: creature.bones,
        clipCount: creature.clips,
      },
    });
  }
  registerNova7EnvironmentAssets(registry);
  return registry;
}
