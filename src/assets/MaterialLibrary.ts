import * as THREE from 'three';
import { AssetRegistry, MaterialPresetEntry } from './AssetRegistry';
import { TextureManager } from './TextureManager';

export type MaterialProfileName =
  | 'character'
  | 'creature'
  | 'ice'
  | 'rock'
  | 'metal'
  | 'painted_metal'
  | 'glass'
  | 'organic'
  | 'emissive'
  | 'holographic';

export const BUILTIN_MATERIAL_PROFILES: Readonly<
  Record<MaterialProfileName, Readonly<MaterialPresetEntry>>
> = {
  character: {
    id: 'profile_character',
    color: 0xe2e8f0,
    roughness: 0.52,
    metalness: 0.18,
  },
  creature: {
    id: 'profile_creature',
    color: 0x7dd3fc,
    roughness: 0.62,
    metalness: 0.08,
    emissive: 0x0e7490,
    emissiveIntensity: 0.25,
  },
  ice: {
    id: 'profile_ice',
    color: 0xbae6fd,
    roughness: 0.22,
    metalness: 0.05,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.08,
  },
  rock: {
    id: 'profile_rock',
    color: 0x334155,
    roughness: 0.9,
    metalness: 0.1,
  },
  metal: {
    id: 'profile_metal',
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.88,
  },
  painted_metal: {
    id: 'profile_painted_metal',
    color: 0xd97706,
    roughness: 0.42,
    metalness: 0.48,
  },
  glass: {
    id: 'profile_glass',
    color: 0xcffafe,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: THREE.DoubleSide,
  },
  organic: {
    id: 'profile_organic',
    color: 0x4d7c6f,
    roughness: 0.74,
    metalness: 0.04,
  },
  emissive: {
    id: 'profile_emissive',
    color: 0x38bdf8,
    roughness: 0.2,
    metalness: 0.1,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.85,
  },
  holographic: {
    id: 'profile_holographic',
    color: 0x22d3ee,
    roughness: 0.15,
    metalness: 0.1,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.45,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  },
};

/**
 * Shared stylized PBR material factory & cache ensuring consistent surface shading,
 * reusable domain profiles, safe transparency/double-sided configuration,
 * imported-material preservation by default, and deterministic disposal.
 */
export class MaterialLibrary {
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly registry: AssetRegistry;
  private readonly textures?: TextureManager;
  private disposed = false;

  constructor(
    registry: AssetRegistry = new AssetRegistry(),
    textures?: TextureManager
  ) {
    this.registry = registry;
    this.textures = textures;
  }

  public get(id: string): THREE.MeshStandardMaterial | null {
    return this.materials.get(id) ?? null;
  }

  public has(id: string): boolean {
    return this.materials.has(id);
  }

  public listProfileNames(): ReadonlyArray<MaterialProfileName> {
    return Object.keys(BUILTIN_MATERIAL_PROFILES) as MaterialProfileName[];
  }

  /**
   * Returns a cached shared PBR material for one of the 10 reusable material profiles.
   * Optional overrides create a keyed variant without mutating the base profile material.
   */
  public getOrCreateProfile(
    profile: MaterialProfileName,
    overrides?: Partial<Omit<MaterialPresetEntry, 'id'>> & { variantId?: string }
  ): THREE.MeshStandardMaterial {
    const base = BUILTIN_MATERIAL_PROFILES[profile];
    if (!base) {
      throw new Error(`Unknown material profile '${profile}'.`);
    }
    if (!overrides) {
      return this.getOrCreate(base);
    }
    const variantKey =
      overrides.variantId ??
      `${base.id}::${overrides.color ?? base.color}:${overrides.roughness ?? base.roughness}:${overrides.metalness ?? base.metalness}:${overrides.opacity ?? base.opacity ?? 1}:${overrides.side ?? base.side ?? THREE.FrontSide}`;
    return this.getOrCreate({
      ...base,
      ...overrides,
      id: variantKey,
    });
  }

  public getOrCreate(preset: MaterialPresetEntry): THREE.MeshStandardMaterial {
    if (this.disposed) {
      throw new Error('Cannot create materials on a disposed MaterialLibrary.');
    }
    const existing = this.materials.get(preset.id);
    if (existing) {
      return existing;
    }

    const transparent = Boolean(
      preset.transparent || (preset.opacity !== undefined && preset.opacity < 1)
    );
    const opacity =
      preset.opacity !== undefined
        ? Math.max(0, Math.min(1, preset.opacity))
        : 1;

    const material = new THREE.MeshStandardMaterial({
      color: preset.color,
      roughness: Math.max(0, Math.min(1, preset.roughness)),
      metalness: Math.max(0, Math.min(1, preset.metalness)),
      emissive: preset.emissive !== undefined ? preset.emissive : 0x000000,
      emissiveIntensity: preset.emissiveIntensity ?? 1.0,
      flatShading: preset.flatShading ?? false,
      transparent,
      opacity,
      depthWrite: preset.depthWrite ?? !transparent,
      side: preset.side ?? THREE.FrontSide,
    });
    material.name = preset.id;

    this.materials.set(preset.id, material);
    return material;
  }

  public async getOrCreateAsync(id: string): Promise<THREE.MeshStandardMaterial> {
    const existing = this.materials.get(id);
    if (existing) return existing;

    const preset = this.registry.getMaterialPreset(id);
    if (!preset) {
      const profileMatch = (
        Object.values(BUILTIN_MATERIAL_PROFILES) as ReadonlyArray<MaterialPresetEntry>
      ).find((p) => p.id === id);
      if (profileMatch) {
        return this.getOrCreate(profileMatch);
      }
      throw new Error(`Material preset '${id}' is not registered in AssetRegistry.`);
    }

    const material = this.getOrCreate(preset);
    if (!this.textures) {
      return material;
    }

    const tasks: Array<Promise<void>> = [];
    const bindMap = (
      textureId: string | undefined,
      assign: (tex: THREE.Texture) => void
    ) => {
      if (!textureId) return;
      tasks.push(
        this.textures!.loadById(textureId).then((tex) => {
          if (!this.disposed) {
            assign(tex);
            material.needsUpdate = true;
          }
        })
      );
    };

    bindMap(preset.mapTextureId, (tex) => {
      material.map = tex;
    });
    bindMap(preset.normalTextureId, (tex) => {
      material.normalMap = tex;
    });
    bindMap(preset.roughnessTextureId, (tex) => {
      material.roughnessMap = tex;
    });
    bindMap(preset.metalnessTextureId, (tex) => {
      material.metalnessMap = tex;
    });
    bindMap(preset.aoTextureId, (tex) => {
      material.aoMap = tex;
    });
    bindMap(preset.emissiveTextureId, (tex) => {
      material.emissiveMap = tex;
    });

    await Promise.all(tasks);
    return material;
  }

  /**
   * Explicitly replaces mesh materials on an instantiated model ONLY when requested
   * by asset configuration. Imported model materials remain untouched by default.
   */
  public applyExplicitMaterialOverride(
    root: THREE.Object3D,
    materialOrPresetId: THREE.Material | string
  ): number {
    let replacement: THREE.Material | null = null;
    if (typeof materialOrPresetId === 'string') {
      const preset = this.registry.getMaterialPreset(materialOrPresetId);
      if (preset) {
        replacement = this.getOrCreate(preset);
      } else if (materialOrPresetId in BUILTIN_MATERIAL_PROFILES) {
        replacement = this.getOrCreateProfile(
          materialOrPresetId as MaterialProfileName
        );
      } else {
        throw new Error(
          `Cannot apply material override '${materialOrPresetId}': preset or profile not found.`
        );
      }
    } else {
      replacement = materialOrPresetId;
    }

    let replacedMeshes = 0;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = replacement!;
        replacedMeshes++;
      }
    });
    return replacedMeshes;
  }

  public getCount(): number {
    return this.materials.size;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.materials.clear();
  }
}
