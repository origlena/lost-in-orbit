export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 32;
export const ATLAS_TILE_COUNT = 8;

export enum VoxelBlockType {
  AIR = 0,
  REGOLITH = 1,
  BASALT = 2,
  OBSIDIAN = 3,
  CRYSTAL_ORE = 4,
  CRATER_DUST = 5,
  ALLOY_PLATE = 6,
}

export interface VoxelBlockDefinition {
  id: VoxelBlockType;
  name: string;
  solid: boolean;
  opaque: boolean;
  tiles: {
    top: number;
    side: number;
    bottom: number;
  };
}

export const BLOCK_REGISTRY: Record<VoxelBlockType, VoxelBlockDefinition> = {
  [VoxelBlockType.AIR]: {
    id: VoxelBlockType.AIR,
    name: 'Air',
    solid: false,
    opaque: false,
    tiles: { top: 0, side: 0, bottom: 0 },
  },
  [VoxelBlockType.REGOLITH]: {
    id: VoxelBlockType.REGOLITH,
    name: 'Alien Regolith',
    solid: true,
    opaque: true,
    tiles: { top: 0, side: 1, bottom: 2 },
  },
  [VoxelBlockType.BASALT]: {
    id: VoxelBlockType.BASALT,
    name: 'Lunar Basalt',
    solid: true,
    opaque: true,
    tiles: { top: 2, side: 2, bottom: 2 },
  },
  [VoxelBlockType.OBSIDIAN]: {
    id: VoxelBlockType.OBSIDIAN,
    name: 'Exo-Obsidian',
    solid: true,
    opaque: true,
    tiles: { top: 3, side: 3, bottom: 3 },
  },
  [VoxelBlockType.CRYSTAL_ORE]: {
    id: VoxelBlockType.CRYSTAL_ORE,
    name: 'Aether Crystal Vein',
    solid: true,
    opaque: true,
    tiles: { top: 4, side: 4, bottom: 2 },
  },
  [VoxelBlockType.CRATER_DUST]: {
    id: VoxelBlockType.CRATER_DUST,
    name: 'Ochre Crater Dust',
    solid: true,
    opaque: true,
    tiles: { top: 5, side: 5, bottom: 2 },
  },
  [VoxelBlockType.ALLOY_PLATE]: {
    id: VoxelBlockType.ALLOY_PLATE,
    name: 'Landing Pad Alloy',
    solid: true,
    opaque: true,
    tiles: { top: 6, side: 7, bottom: 7 },
  },
};

export function isBlockSolid(type: VoxelBlockType): boolean {
  return BLOCK_REGISTRY[type]?.solid ?? false;
}

export function isBlockOpaque(type: VoxelBlockType): boolean {
  return BLOCK_REGISTRY[type]?.opaque ?? false;
}
