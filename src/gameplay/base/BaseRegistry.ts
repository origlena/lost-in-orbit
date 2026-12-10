import { ItemId } from '../inventory/ItemTypes';
import { BaseStructureDefinition, BaseStructureId } from './BaseTypes';

export const MAX_BASE_PLACEMENT_DISTANCE = 8.0;
export const STORAGE_CONTAINER_INTERACTION_RADIUS = 5.0;
export const STORAGE_CONTAINER_SLOTS = 12;

/**
 * Starter base construction catalog. Every structure consumes real collectible
 * or craftable inventory items from ItemRegistry.
 */
export const BASE_STRUCTURE_DEFINITIONS: readonly BaseStructureDefinition[] = [
  {
    id: BaseStructureId.BASE_FLOOR,
    name: 'Base Floor',
    shortName: 'Floor',
    description:
      'Reinforced level decking panel that creates a clean foundation for base modules.',
    footprint: { width: 1, height: 1, depth: 1 },
    walkableTopOffset: 0.22,
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 1 },
      { itemId: ItemId.REGOLITH_BLOCK, quantity: 1 },
    ],
    powerProduced: 0,
    powerConsumed: 0,
    storageSlots: 0,
    safeZoneRadius: 0,
  },
  {
    id: BaseStructureId.BASE_WALL,
    name: 'Base Wall',
    shortName: 'Wall',
    description:
      'Solid composite bulkhead wall for enclosing shelters and windbreaks.',
    footprint: { width: 1, height: 2, depth: 1 },
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 1 },
    ],
    powerProduced: 0,
    powerConsumed: 0,
    storageSlots: 0,
    safeZoneRadius: 0,
  },
  {
    id: BaseStructureId.BASE_DOORWAY,
    name: 'Base Doorway',
    shortName: 'Doorway',
    description:
      'Reinforced bulkhead frame with solid side jambs and an open walkable entry.',
    footprint: { width: 1, height: 2, depth: 1 },
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      { itemId: ItemId.REGOLITH_BLOCK, quantity: 1 },
    ],
    powerProduced: 0,
    powerConsumed: 0,
    storageSlots: 0,
    safeZoneRadius: 0,
  },
  {
    id: BaseStructureId.STORAGE_CONTAINER,
    name: 'Storage Container',
    shortName: 'Storage',
    description:
      'Pressurized 12-slot supply locker for storing mined ores, blocks, and crafted gear.',
    footprint: { width: 1, height: 1, depth: 1 },
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 2 },
    ],
    powerProduced: 0,
    powerConsumed: 0,
    storageSlots: STORAGE_CONTAINER_SLOTS,
    safeZoneRadius: 0,
  },
  {
    id: BaseStructureId.SOLAR_GENERATOR,
    name: 'Solar Generator',
    shortName: 'Solar Gen',
    description:
      'Photovoltaic collector array generating +10 W of clean power for nearby base habitats.',
    footprint: { width: 1, height: 2, depth: 1 },
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.CRATER_DUST_BLOCK, quantity: 1 },
    ],
    powerProduced: 10,
    powerConsumed: 0,
    storageSlots: 0,
    safeZoneRadius: 0,
  },
  {
    id: BaseStructureId.HABITAT_MODULE,
    name: 'Habitat Module',
    shortName: 'Habitat',
    description:
      'Pressurized 3×3 survival shelter requiring 6 W power to project a 6.5m breathable safe zone.',
    footprint: { width: 3, height: 3, depth: 3 },
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 4 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 2 },
    ],
    powerProduced: 0,
    powerConsumed: 6,
    storageSlots: 0,
    safeZoneRadius: 6.5,
  },
  {
    id: BaseStructureId.FUEL_CELL_STATION,
    name: 'Fuel Cell Station',
    shortName: 'Fuel Stn',
    description:
      'Cryogenic propellant condenser requiring 4 W grid power to stabilize spacecraft departure fuel lines.',
    footprint: { width: 1, height: 2, depth: 1 },
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      { itemId: ItemId.POWER_CELL, quantity: 1 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 1 },
    ],
    powerProduced: 0,
    powerConsumed: 4,
    storageSlots: 0,
    safeZoneRadius: 0,
  },
];

export class BaseRegistry {
  private readonly structures = new Map<BaseStructureId, BaseStructureDefinition>();

  constructor(
    definitions: readonly BaseStructureDefinition[] = BASE_STRUCTURE_DEFINITIONS
  ) {
    for (const def of definitions) {
      this.structures.set(def.id, def);
    }
  }

  public getAll(): BaseStructureDefinition[] {
    return Array.from(this.structures.values());
  }

  public getById(id: BaseStructureId): BaseStructureDefinition | null {
    return this.structures.get(id) ?? null;
  }
}
