import { ItemId } from '../inventory/ItemTypes';

export enum CraftingCategory {
  SURVIVAL = 'survival',
  UTILITY = 'utility',
  EQUIPMENT = 'equipment',
}

export interface RecipeItemStack {
  itemId: ItemId;
  quantity: number;
}

export interface CraftingRecipe {
  id: string;
  name: string;
  description: string;
  category: CraftingCategory;
  requiresWorkstation: boolean;
  ingredients: readonly RecipeItemStack[];
  output: RecipeItemStack;
}

export interface CraftValidation {
  canCraft: boolean;
  reason?: string;
  missingIngredients: Array<{
    itemId: ItemId;
    required: number;
    available: number;
  }>;
  missingWorkstation: boolean;
  inventoryFull: boolean;
}

export interface CraftResult {
  ok: boolean;
  recipeId: string;
  outputItemId?: ItemId;
  outputQuantity?: number;
  reason?: string;
}

export interface CraftingCompletedEvent {
  recipe: CraftingRecipe;
  timestamp: number;
}
