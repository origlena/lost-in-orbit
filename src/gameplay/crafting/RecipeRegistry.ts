import { ItemId } from '../inventory/ItemTypes';
import { CraftingCategory, CraftingRecipe } from './CraftingTypes';

/**
 * Data-driven Phase 2 crafting recipes grounded strictly in real collectible exoplanet resources.
 */
export const CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  {
    id: 'craft_o2_canister',
    name: 'Emergency O₂ Canister',
    description: 'Extract breathable oxygen from Aether Crystals stabilized with Crater Dust (+40 O₂).',
    category: CraftingCategory.SURVIVAL,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.CRATER_DUST_BLOCK, quantity: 1 },
    ],
    output: { itemId: ItemId.OXYGEN_CANISTER, quantity: 1 },
  },
  {
    id: 'craft_med_gel',
    name: 'Emergency Med-Gel',
    description: 'Synthesize a restorative bio-polymer seal from Regolith minerals and Aether Crystal (+35 HP).',
    category: CraftingCategory.SURVIVAL,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.REGOLITH_BLOCK, quantity: 2 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 1 },
    ],
    output: { itemId: ItemId.MED_GEL_PATCH, quantity: 1 },
  },
  {
    id: 'craft_alloy_plate',
    name: 'Landing Pad Alloy',
    description: 'Smelt Lunar Basalt and Ochre Crater Dust into 2 reinforced building plates.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.BASALT_BLOCK, quantity: 2 },
      { itemId: ItemId.CRATER_DUST_BLOCK, quantity: 1 },
    ],
    output: { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
  },
  {
    id: 'craft_portable_light',
    name: 'Portable Light Beacon',
    description: 'Assemble an Aether Crystal emitter inside an Alloy housing for deployable terrain lighting.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 1 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 1 },
    ],
    output: { itemId: ItemId.PORTABLE_LIGHT, quantity: 1 },
  },
  {
    id: 'craft_improved_o2_tank',
    name: 'Improved O₂ Tank',
    description: 'Fabricate a high-capacity dual-cell oxygen tank (+60 Max O₂) at the Landing Pod Workstation.',
    category: CraftingCategory.EQUIPMENT,
    requiresWorkstation: true,
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 3 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 3 },
      { itemId: ItemId.OBSIDIAN_BLOCK, quantity: 1 },
    ],
    output: { itemId: ItemId.IMPROVED_O2_TANK, quantity: 1 },
  },
  {
    id: 'craft_reinforced_suit_seal',
    name: 'Reinforced Suit Seal',
    description: 'Press-fit an Exo-Obsidian pressure gasket (-25% O₂ drain, +25 Max HP) at the Landing Pod Workstation.',
    category: CraftingCategory.EQUIPMENT,
    requiresWorkstation: true,
    ingredients: [
      { itemId: ItemId.OBSIDIAN_BLOCK, quantity: 2 },
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 2 },
    ],
    output: { itemId: ItemId.REINFORCED_SUIT_SEAL, quantity: 1 },
  },
  {
    id: 'craft_power_cell',
    name: 'Power Cell',
    description: 'Assemble a regulated energy core from Aether Crystals, Alloy Plates, and Crater Dust for ship power systems.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
      { itemId: ItemId.CRATER_DUST_BLOCK, quantity: 1 },
    ],
    output: { itemId: ItemId.POWER_CELL, quantity: 1 },
  },
  {
    id: 'craft_life_support_filter',
    name: 'Life-Support Filter',
    description: 'Fabricate an atmospheric oxygen scrubber module at the Landing Pod Workstation for spacecraft life support.',
    category: CraftingCategory.SURVIVAL,
    requiresWorkstation: true,
    ingredients: [
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 2 },
      { itemId: ItemId.OXYGEN_CANISTER, quantity: 1 },
    ],
    output: { itemId: ItemId.LIFE_SUPPORT_FILTER, quantity: 1 },
  },
  {
    id: 'craft_electronic_components',
    name: 'Electronic Parts',
    description: 'Etch Aether Crystal conductors onto Alloy substrates to assemble circuit relays for outpost power and comms.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 2 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
    ],
    output: { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
  },
  {
    id: 'craft_comms_relay_module',
    name: 'Comms Relay Module',
    description: 'Combine Electronic Parts, a Power Cell, and Alloy shielding into a long-range signal transceiver.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
      { itemId: ItemId.POWER_CELL, quantity: 1 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
    ],
    output: { itemId: ItemId.COMMS_RELAY_MODULE, quantity: 1 },
  },
  {
    id: 'craft_subglacial_electronics',
    name: 'Refine Sub-Glacial Relays',
    description: 'Synthesize field Electronic Parts directly from Sub-Glacial Crystals collected beneath the ice.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.SUBGLACIAL_CRYSTAL, quantity: 2 },
    ],
    output: { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
  },
  {
    id: 'craft_propulsion_component',
    name: 'Propulsion Thruster Assembly',
    description: 'Forge a high-thrust engine injector from Alloy Plates, a Power Cell, and Electronic Parts.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 3 },
      { itemId: ItemId.POWER_CELL, quantity: 1 },
      { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
    ],
    output: { itemId: ItemId.PROPULSION_COMPONENT, quantity: 1 },
  },
  {
    id: 'craft_fuel_cell',
    name: 'Cryogenic Fuel Cell',
    description: 'Synthesize pressurized departure propellant using Aether Crystals, Basalt containment, and a Power Cell.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.AETHER_CRYSTAL, quantity: 3 },
      { itemId: ItemId.POWER_CELL, quantity: 1 },
      { itemId: ItemId.BASALT_BLOCK, quantity: 2 },
    ],
    output: { itemId: ItemId.FUEL_CELL, quantity: 1 },
  },
  {
    id: 'craft_launch_control_module',
    name: 'Launch Control Module',
    description: 'Integrate Electronic Parts, a Comms Relay Module, and Alloy shielding into a pre-launch flight controller.',
    category: CraftingCategory.UTILITY,
    requiresWorkstation: false,
    ingredients: [
      { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 2 },
      { itemId: ItemId.COMMS_RELAY_MODULE, quantity: 1 },
      { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
    ],
    output: { itemId: ItemId.LAUNCH_CONTROL_MODULE, quantity: 1 },
  },
];

export class RecipeRegistry {
  private readonly recipes = new Map<string, CraftingRecipe>();

  constructor(initialRecipes: readonly CraftingRecipe[] = CRAFTING_RECIPES) {
    for (const recipe of initialRecipes) {
      this.recipes.set(recipe.id, recipe);
    }
  }

  public getAll(): CraftingRecipe[] {
    return Array.from(this.recipes.values());
  }

  public getById(id: string): CraftingRecipe | null {
    return this.recipes.get(id) ?? null;
  }

  public getByCategory(category: CraftingCategory): CraftingRecipe[] {
    return this.getAll().filter((r) => r.category === category);
  }
}
