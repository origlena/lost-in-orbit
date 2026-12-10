import { getItemDefinition } from '../inventory/ItemRegistry';
import { InventorySystem } from '../inventory/InventorySystem';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import { DEFAULT_SURVIVAL_CONFIG, SurvivalBalanceConfig } from './SurvivalConfig';

export interface EquipmentSnapshot {
  [EquipmentSlot.OXYGEN_TANK]: ItemId | null;
  [EquipmentSlot.SUIT_MOD]: ItemId | null;
}

export interface ComputedEquipmentStats {
  maxOxygen: number;
  maxHealth: number;
  oxygenConsumptionMultiplier: number;
}

export interface EquipResult {
  ok: boolean;
  equippedItemId?: ItemId;
  previousItemId?: ItemId | null;
  reason?: string;
}

type EquipmentListener = (
  snapshot: EquipmentSnapshot,
  stats: ComputedEquipmentStats
) => void;

/**
 * Data-driven survival equipment manager affecting real max oxygen, max health,
 * and oxygen consumption multipliers.
 */
export class EquipmentSystem {
  private readonly baseConfig: SurvivalBalanceConfig;
  private readonly equipped: EquipmentSnapshot = {
    [EquipmentSlot.OXYGEN_TANK]: ItemId.STANDARD_O2_TANK,
    [EquipmentSlot.SUIT_MOD]: null,
  };
  private readonly listeners = new Set<EquipmentListener>();

  constructor(config: Partial<SurvivalBalanceConfig> = {}) {
    this.baseConfig = { ...DEFAULT_SURVIVAL_CONFIG, ...config };
  }

  public onChange(listener: EquipmentListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getSnapshot(): EquipmentSnapshot {
    return { ...this.equipped };
  }

  public getEquippedInSlot(slot: EquipmentSlot): ItemId | null {
    return this.equipped[slot];
  }

  public computeStats(): ComputedEquipmentStats {
    let maxOxygen = this.baseConfig.baseMaxOxygen;
    let maxHealth = this.baseConfig.baseMaxHealth;
    let oxygenConsumptionMultiplier = 1.0;

    for (const slot of [EquipmentSlot.OXYGEN_TANK, EquipmentSlot.SUIT_MOD]) {
      const itemId = this.equipped[slot];
      if (!itemId) continue;
      const bonus = getItemDefinition(itemId).equipment;
      if (!bonus) continue;
      if (bonus.maxOxygenBonus) maxOxygen += bonus.maxOxygenBonus;
      if (bonus.maxHealthBonus) maxHealth += bonus.maxHealthBonus;
      if (bonus.oxygenConsumptionMultiplier) {
        oxygenConsumptionMultiplier *= bonus.oxygenConsumptionMultiplier;
      }
    }

    return {
      maxOxygen,
      maxHealth,
      oxygenConsumptionMultiplier,
    };
  }

  /**
   * Equips an equipment item from a specific inventory slot, swapping any previously
   * equipped item in that slot back into inventory without losing items.
   */
  public equipFromInventorySlot(
    slotIndex: number,
    inventory: InventorySystem
  ): EquipResult {
    const invSlot = inventory.getSlot(slotIndex);
    if (!invSlot || !invSlot.itemId || invSlot.quantity < 1) {
      return { ok: false, reason: 'No item in slot' };
    }
    const def = getItemDefinition(invSlot.itemId);
    if (!def.equipment) {
      return { ok: false, reason: 'Item cannot be equipped' };
    }

    const eqSlot = def.equipment.slot;
    const prev = this.equipped[eqSlot];
    if (prev === invSlot.itemId) {
      return { ok: false, reason: `${def.name} is already equipped` };
    }

    // Verify swapped-out item fits after consuming the new item
    const consume = [{ itemId: invSlot.itemId, quantity: 1 }];
    const produce = prev ? [{ itemId: prev, quantity: 1 }] : [];
    if (!inventory.canFitTransaction(consume, produce)) {
      return { ok: false, reason: 'Inventory full — cannot swap equipment' };
    }

    const removed = inventory.removeFromSlot(slotIndex, 1);
    if (!removed.ok) {
      return { ok: false, reason: removed.reason ?? 'Failed to remove item' };
    }

    if (prev) {
      inventory.addItem(prev, 1, false);
    }

    this.equipped[eqSlot] = invSlot.itemId;
    this.emitChange();
    return {
      ok: true,
      equippedItemId: invSlot.itemId,
      previousItemId: prev,
    };
  }

  /**
   * Unequips an equipment slot back into inventory (except standard O₂ tank if replacing isn't requested;
   * allows unequipping any upgrade cleanly into inventory).
   */
  public unequipSlot(
    slot: EquipmentSlot,
    inventory: InventorySystem
  ): EquipResult {
    const current = this.equipped[slot];
    if (!current) {
      return { ok: false, reason: 'Slot is already empty' };
    }
    if (!inventory.canAddItem(current, 1)) {
      return { ok: false, reason: 'Inventory full' };
    }
    inventory.addItem(current, 1, false);
    this.equipped[slot] = null;
    this.emitChange();
    return { ok: true, previousItemId: current };
  }

  public resetDefault(): void {
    this.equipped[EquipmentSlot.OXYGEN_TANK] = ItemId.STANDARD_O2_TANK;
    this.equipped[EquipmentSlot.SUIT_MOD] = null;
    this.emitChange();
  }

  public restoreSnapshot(snapshot: EquipmentSnapshot): void {
    this.equipped[EquipmentSlot.OXYGEN_TANK] =
      snapshot[EquipmentSlot.OXYGEN_TANK] ?? null;
    this.equipped[EquipmentSlot.SUIT_MOD] =
      snapshot[EquipmentSlot.SUIT_MOD] ?? null;
    this.emitChange();
  }

  private emitChange(): void {
    const snap = this.getSnapshot();
    const stats = this.computeStats();
    for (const l of this.listeners) l(snap, stats);
  }
}
