import { ItemId } from '../inventory/ItemTypes';

export enum ShipSystemId {
  HULL_INTEGRITY = 'hull_integrity',
  POWER_CORE = 'power_core',
  LIFE_SUPPORT = 'life_support',
}

export type ShipRepairStatus = 'locked' | 'damaged' | 'repaired';

export interface ShipIngredientRequirement {
  itemId: ItemId;
  quantity: number;
}

export interface ShipSystemDefinition {
  id: ShipSystemId;
  name: string;
  shortName: string;
  description: string;
  unlockSummary: string;
  prerequisite: ShipSystemId | null;
  ingredients: readonly ShipIngredientRequirement[];
}

export interface ShipVisualState {
  hullRepaired: boolean;
  airlockOpen: boolean;
  powerRestored: boolean;
  lifeSupportActive: boolean;
  repairedCount: number;
  totalCount: number;
}

export interface ShipRepairValidation {
  canRepair: boolean;
  status: ShipRepairStatus;
  reason?: string;
  missingIngredients: Array<{
    itemId: ItemId;
    required: number;
    available: number;
  }>;
}

export interface ShipRepairResult {
  ok: boolean;
  systemId: ShipSystemId;
  reason?: string;
  message: string;
  visualState: ShipVisualState;
}

export interface ShipSystemHudItem {
  id: ShipSystemId;
  name: string;
  description: string;
  unlockSummary: string;
  status: ShipRepairStatus;
  prerequisiteName: string | null;
  ingredients: readonly ShipIngredientRequirement[];
}

export interface ShipHudState {
  isPanelOpen: boolean;
  inRange: boolean;
  distance: number;
  repairedCount: number;
  totalCount: number;
  visualState: ShipVisualState;
  systems: ShipSystemHudItem[];
}
