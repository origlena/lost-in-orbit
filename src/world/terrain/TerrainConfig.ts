export interface TerrainPrototypeConfig {
  seed: number;
  width: number;
  depth: number;
  resolution: number;
  baseHeight: number;
  heightScale: number;
  noiseFrequency: number;
  noiseOctaves: number;
  surfaceRoughness: number;
  spawnX: number;
  spawnZ: number;
  spawnFlatRadius: number;
}

export const DEFAULT_TERRAIN_PROTOTYPE_CONFIG: Readonly<TerrainPrototypeConfig> = {
  seed: 44209,
  width: 160,
  depth: 160,
  resolution: 112,
  baseHeight: 6,
  heightScale: 7.5,
  noiseFrequency: 0.026,
  noiseOctaves: 4,
  surfaceRoughness: 0.48,
  spawnX: 0.5,
  spawnZ: 1.5,
  spawnFlatRadius: 8.5,
};

export function normalizeTerrainConfig(
  partial: Partial<TerrainPrototypeConfig> = {}
): TerrainPrototypeConfig {
  const merged = { ...DEFAULT_TERRAIN_PROTOTYPE_CONFIG, ...partial };
  return {
    seed: Number.isFinite(merged.seed) ? Math.floor(merged.seed) : 44209,
    width: Math.max(16, Number.isFinite(merged.width) ? merged.width : 128),
    depth: Math.max(16, Number.isFinite(merged.depth) ? merged.depth : 128),
    resolution: Math.max(
      4,
      Math.min(256, Math.floor(Number.isFinite(merged.resolution) ? merged.resolution : 96))
    ),
    baseHeight: Number.isFinite(merged.baseHeight) ? merged.baseHeight : 6,
    heightScale: Math.max(0.1, Number.isFinite(merged.heightScale) ? merged.heightScale : 7.5),
    noiseFrequency: Math.max(
      0.001,
      Number.isFinite(merged.noiseFrequency) ? merged.noiseFrequency : 0.026
    ),
    noiseOctaves: Math.max(
      1,
      Math.min(8, Math.floor(Number.isFinite(merged.noiseOctaves) ? merged.noiseOctaves : 4))
    ),
    surfaceRoughness: Math.max(
      0.1,
      Math.min(0.85, Number.isFinite(merged.surfaceRoughness) ? merged.surfaceRoughness : 0.48)
    ),
    spawnX: Number.isFinite(merged.spawnX) ? merged.spawnX : 0.5,
    spawnZ: Number.isFinite(merged.spawnZ) ? merged.spawnZ : 1.5,
    spawnFlatRadius: Math.max(
      0,
      Number.isFinite(merged.spawnFlatRadius) ? merged.spawnFlatRadius : 8.5
    ),
  };
}
