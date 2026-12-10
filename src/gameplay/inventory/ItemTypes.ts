import { VoxelBlockType } from '../../world/VoxelTypes';

export enum ItemId {
  REGOLITH_BLOCK = 'regolith_block',
  BASALT_BLOCK = 'basalt_block',
  OBSIDIAN_BLOCK = 'obsidian_block',
  AETHER_CRYSTAL = 'aether_crystal',
  CRATER_DUST_BLOCK = 'crater_dust_block',
  ALLOY_PLATE_BLOCK = 'alloy_plate_block',
  OXYGEN_CANISTER = 'oxygen_canister',
  MED_GEL_PATCH = 'med_gel_patch',
  PORTABLE_LIGHT = 'portable_light',
  STANDARD_O2_TANK = 'standard_o2_tank',
  IMPROVED_O2_TANK = 'improved_o2_tank',
  REINFORCED_SUIT_SEAL = 'reinforced_suit_seal',
  POWER_CELL = 'power_cell',
  LIFE_SUPPORT_FILTER = 'life_support_filter',
  ELECTRONIC_COMPONENTS = 'electronic_components',
  COMMS_RELAY_MODULE = 'comms_relay_module',
  RESEARCH_DATA_CORE = 'research_data_core',
  SUBGLACIAL_CRYSTAL = 'subglacial_crystal',
  NAVIGATION_COMPONENT = 'navigation_component',
  DEEP_SIGNAL_DATA = 'deep_signal_data',
  LOST_NAVIGATION_CORE = 'lost_navigation_core',
  PROPULSION_COMPONENT = 'propulsion_component',
  FUEL_CELL = 'fuel_cell',
  LAUNCH_CONTROL_MODULE = 'launch_control_module',
}

export enum ItemCategory {
  BLOCK = 'block',
  RESOURCE = 'resource',
  CONSUMABLE = 'consumable',
  UTILITY = 'utility',
  EQUIPMENT = 'equipment',
}

export enum EquipmentSlot {
  OXYGEN_TANK = 'oxygenTank',
  SUIT_MOD = 'suitMod',
}

export interface ItemEquipmentBonus {
  slot: EquipmentSlot;
  maxOxygenBonus?: number;
  oxygenConsumptionMultiplier?: number;
  maxHealthBonus?: number;
}

export interface ItemConsumableEffect {
  restoreOxygen?: number;
  restoreHealth?: number;
}

export interface ItemDefinition {
  id: ItemId;
  name: string;
  shortName: string;
  description: string;
  category: ItemCategory;
  maxStack: number;
  placeableBlock?: VoxelBlockType;
  deployableLight?: boolean;
  consumable?: ItemConsumableEffect;
  equipment?: ItemEquipmentBonus;
}

export interface SerializedInventorySlot {
  itemId: ItemId | null;
  quantity: number;
}

export interface SerializedInventory {
  version: 1;
  hotbarSize: number;
  backpackSize: number;
  selectedHotbarSlot: number;
  slots: SerializedInventorySlot[];
}
