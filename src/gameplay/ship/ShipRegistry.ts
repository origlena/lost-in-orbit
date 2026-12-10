import { ItemId } from '../inventory/ItemTypes';
import { ShipSystemDefinition, ShipSystemId } from './ShipTypes';

export const SPACECRAFT_SAFE_ZONE_ID = 'spacecraft-life-support';
export const SPACECRAFT_SAFE_ZONE_RADIUS = 8.5;
export const SPACECRAFT_INTERACTION_RADIUS = 9.2;

/**
 * Authoritative data-driven repair definitions for the damaged orbital spacecraft.
 * Every ingredient maps directly to real collectible or craftable items in ItemRegistry.
 */
export const SHIP_SYSTEM_DEFINITIONS: readonly ShipSystemDefinition[] = [
  {
    id: ShipSystemId.HULL_INTEGRITY,
    name: 'Hull Integrity',
    shortName: 'Hull',
    description:
      'Seal outer hull breaches and re-align the jammed aft airlock bulkhead frame.',
    unlockSummary:
      'Repairs outer hull plating, opens walkable interior cabin, and unlocks Power Core access.',
    prerequisite: null,
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 4 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 4 },
    ],
  },
  {
    id: ShipSystemId.POWER_CORE,
    name: 'Power Core',
    shortName: 'Power',
    description:
      'Install a regulated Power Cell and crystal bus relays into the spacecraft reactor bay.',
    unlockSummary:
      'Activates cabin lighting, illuminated flight panels, navigation lights, and unlocks Life Support.',
    prerequisite: ShipSystemId.HULL_INTEGRITY,
    ingredients: [
      { itemId: ItemId.POWER_CELL, quantity: 1 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 3 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
    ],
  },
  {
    id: ShipSystemId.LIFE_SUPPORT,
    name: 'Life Support',
    shortName: 'Life Support',
    description:
      'Mount an atmospheric scrubber filter and pressure manifold to restore cabin air.',
    unlockSummary:
      'Pressurizes the spacecraft interior and creates an independent 8.5m breathable safe zone.',
    prerequisite: ShipSystemId.POWER_CORE,
    ingredients: [
      { itemId: ItemId.LIFE_SUPPORT_FILTER, quantity: 1 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
    ],
  },
];

export class ShipRegistry {
  private readonly systems = new Map<ShipSystemId, ShipSystemDefinition>();

  constructor(
    definitions: readonly ShipSystemDefinition[] = SHIP_SYSTEM_DEFINITIONS
  ) {
    for (const def of definitions) {
      this.systems.set(def.id, def);
    }
  }

  public getAll(): ShipSystemDefinition[] {
    return Array.from(this.systems.values());
  }

  public getById(id: ShipSystemId): ShipSystemDefinition | null {
    return this.systems.get(id) ?? null;
  }
}
