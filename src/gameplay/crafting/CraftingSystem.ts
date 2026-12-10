import { InventorySystem } from '../inventory/InventorySystem';
import {
  CraftingCompletedEvent,
  CraftingRecipe,
  CraftResult,
  CraftValidation,
} from './CraftingTypes';
import { RecipeRegistry } from './RecipeRegistry';

type CraftListener = (event: CraftingCompletedEvent) => void;

/**
 * Pure atomic crafting engine.
 * Validates workstation access, ingredients, and post-consumption inventory capacity
 * before mutating inventory so failed crafts never consume ingredients or drop outputs.
 */
export class CraftingSystem {
  public readonly registry: RecipeRegistry;
  private readonly craftListeners = new Set<CraftListener>();

  constructor(registry: RecipeRegistry = new RecipeRegistry()) {
    this.registry = registry;
  }

  public onCrafted(listener: CraftListener): () => void {
    this.craftListeners.add(listener);
    return () => this.craftListeners.delete(listener);
  }

  public getRecipes(): CraftingRecipe[] {
    return this.registry.getAll();
  }

  public validateCraft(
    recipeId: string,
    inventory: InventorySystem,
    hasWorkstationAccess: boolean
  ): CraftValidation {
    const recipe = this.registry.getById(recipeId);
    if (!recipe) {
      return {
        canCraft: false,
        reason: 'Unknown recipe',
        missingIngredients: [],
        missingWorkstation: false,
        inventoryFull: false,
      };
    }

    const missingWorkstation =
      recipe.requiresWorkstation && !hasWorkstationAccess;
    const missingIngredients: CraftValidation['missingIngredients'] = [];

    for (const ing of recipe.ingredients) {
      const available = inventory.getItemCount(ing.itemId);
      if (available < ing.quantity) {
        missingIngredients.push({
          itemId: ing.itemId,
          required: ing.quantity,
          available,
        });
      }
    }

    if (missingWorkstation) {
      return {
        canCraft: false,
        reason: 'Requires Landing Pod Workstation',
        missingIngredients,
        missingWorkstation: true,
        inventoryFull: false,
      };
    }

    if (missingIngredients.length > 0) {
      return {
        canCraft: false,
        reason: 'Missing required resources',
        missingIngredients,
        missingWorkstation: false,
        inventoryFull: false,
      };
    }

    const canFit = inventory.canFitTransaction(recipe.ingredients, [
      recipe.output,
    ]);
    if (!canFit) {
      return {
        canCraft: false,
        reason: 'Inventory full — free a slot first',
        missingIngredients: [],
        missingWorkstation: false,
        inventoryFull: true,
      };
    }

    return {
      canCraft: true,
      missingIngredients: [],
      missingWorkstation: false,
      inventoryFull: false,
    };
  }

  public craft(
    recipeId: string,
    inventory: InventorySystem,
    hasWorkstationAccess: boolean
  ): CraftResult {
    const recipe = this.registry.getById(recipeId);
    if (!recipe) {
      return { ok: false, recipeId, reason: 'Unknown recipe' };
    }

    const validation = this.validateCraft(
      recipeId,
      inventory,
      hasWorkstationAccess
    );
    if (!validation.canCraft) {
      return {
        ok: false,
        recipeId,
        reason: validation.reason ?? 'Cannot craft recipe',
      };
    }

    // Snapshot before mutation for defensive atomicity
    const backup = inventory.serialize();

    for (const ing of recipe.ingredients) {
      const removed = inventory.removeItem(ing.itemId, ing.quantity);
      if (!removed.ok) {
        inventory.deserialize(backup);
        return {
          ok: false,
          recipeId,
          reason: removed.reason ?? 'Failed to consume ingredients',
        };
      }
    }

    const added = inventory.addItem(
      recipe.output.itemId,
      recipe.output.quantity,
      false
    );
    if (!added.ok) {
      inventory.deserialize(backup);
      return {
        ok: false,
        recipeId,
        reason: added.reason ?? 'Inventory full',
      };
    }

    const evt: CraftingCompletedEvent = {
      recipe,
      timestamp: Date.now(),
    };
    for (const listener of this.craftListeners) {
      listener(evt);
    }

    return {
      ok: true,
      recipeId,
      outputItemId: recipe.output.itemId,
      outputQuantity: recipe.output.quantity,
    };
  }
}
