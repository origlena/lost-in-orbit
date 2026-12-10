import { InventoryEventBus } from './InventoryEvents';
import { getItemDefinition, isValidItemId } from './ItemRegistry';
import {
  cloneSlot,
  createEmptySlot,
  InventorySlot,
  isSlotEmpty,
} from './InventorySlot';
import { ItemId, SerializedInventory } from './ItemTypes';

export interface InventoryConfig {
  hotbarSize: number;
  backpackSize: number;
}

export const DEFAULT_INVENTORY_CONFIG: InventoryConfig = {
  hotbarSize: 6,
  backpackSize: 18,
};

export interface AddItemResult {
  ok: boolean;
  added: number;
  remainder: number;
  reason?: string;
}

export interface RemoveItemResult {
  ok: boolean;
  removed: number;
  reason?: string;
}

export interface SlotActionResult {
  ok: boolean;
  reason?: string;
}

function isValidPositiveInt(qty: number): boolean {
  return Number.isInteger(qty) && qty > 0;
}

/**
 * Authoritative stackable inventory managing 6 hotbar slots + configurable backpack slots.
 * Enforces integer quantities, stack limits, capacity checks, atomic slot transfers, and serialization.
 */
export class InventorySystem {
  public readonly hotbarSize: number;
  public readonly backpackSize: number;
  public readonly totalSlots: number;
  public readonly events = new InventoryEventBus();

  private readonly slots: InventorySlot[];
  private selectedHotbarSlot = 0;

  constructor(config: Partial<InventoryConfig> = {}) {
    const hotbarSize = config.hotbarSize ?? DEFAULT_INVENTORY_CONFIG.hotbarSize;
    const backpackSize =
      config.backpackSize ?? DEFAULT_INVENTORY_CONFIG.backpackSize;
    if (!Number.isInteger(hotbarSize) || hotbarSize < 1) {
      throw new Error('hotbarSize must be a positive integer');
    }
    if (!Number.isInteger(backpackSize) || backpackSize < 0) {
      throw new Error('backpackSize must be a non-negative integer');
    }
    this.hotbarSize = hotbarSize;
    this.backpackSize = backpackSize;
    this.totalSlots = hotbarSize + backpackSize;
    this.slots = Array.from({ length: this.totalSlots }, (_, i) =>
      createEmptySlot(i)
    );
  }

  public getSelectedHotbarSlot(): number {
    return this.selectedHotbarSlot;
  }

  public selectHotbarSlot(slotIndex: number): number {
    if (!Number.isInteger(slotIndex)) return this.selectedHotbarSlot;
    const normalized =
      ((slotIndex % this.hotbarSize) + this.hotbarSize) % this.hotbarSize;
    if (this.selectedHotbarSlot !== normalized) {
      this.selectedHotbarSlot = normalized;
      this.events.emitChanged();
    }
    return normalized;
  }

  public getSlot(index: number): InventorySlot | null {
    if (!Number.isInteger(index) || index < 0 || index >= this.totalSlots) {
      return null;
    }
    return cloneSlot(this.slots[index]);
  }

  public getSelectedSlot(): InventorySlot {
    return cloneSlot(this.slots[this.selectedHotbarSlot]);
  }

  public getHotbarSlots(): InventorySlot[] {
    return this.slots.slice(0, this.hotbarSize).map(cloneSlot);
  }

  public getBackpackSlots(): InventorySlot[] {
    return this.slots.slice(this.hotbarSize).map(cloneSlot);
  }

  public getAllSlots(): InventorySlot[] {
    return this.slots.map(cloneSlot);
  }

  public getItemCount(itemId: ItemId): number {
    if (!isValidItemId(itemId)) return 0;
    let total = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (slot.itemId === itemId) {
        total += slot.quantity;
      }
    }
    return total;
  }

  public hasItem(itemId: ItemId, quantity: number): boolean {
    if (!isValidItemId(itemId) || !isValidPositiveInt(quantity)) return false;
    return this.getItemCount(itemId) >= quantity;
  }

  /**
   * Computes maximum additional quantity of `itemId` that can currently fit in this inventory.
   */
  public getCapacityFor(itemId: ItemId): number {
    if (!isValidItemId(itemId)) return 0;
    const maxStack = getItemDefinition(itemId).maxStack;
    let capacity = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (isSlotEmpty(slot)) {
        capacity += maxStack;
      } else if (slot.itemId === itemId && slot.quantity < maxStack) {
        capacity += maxStack - slot.quantity;
      }
    }
    return capacity;
  }

  public canAddItem(itemId: ItemId, quantity: number): boolean {
    if (!isValidItemId(itemId) || !isValidPositiveInt(quantity)) return false;
    return this.getCapacityFor(itemId) >= quantity;
  }

  /**
   * Simulates whether removing `consumeItems` and then adding `produceItems` will completely fit
   * without dropping or losing any items. Used by CraftingSystem for atomic capacity validation.
   */
  public canFitTransaction(
    consumeItems: ReadonlyArray<{ itemId: ItemId; quantity: number }>,
    produceItems: ReadonlyArray<{ itemId: ItemId; quantity: number }>
  ): boolean {
    const simSlots = this.slots.map(cloneSlot);

    // 1. Simulate removals
    for (const req of consumeItems) {
      if (!isValidItemId(req.itemId) || !isValidPositiveInt(req.quantity)) {
        return false;
      }
      let remaining = req.quantity;
      for (let i = simSlots.length - 1; i >= 0 && remaining > 0; i--) {
        const s = simSlots[i];
        if (s.itemId === req.itemId && s.quantity > 0) {
          const take = Math.min(s.quantity, remaining);
          s.quantity -= take;
          remaining -= take;
          if (s.quantity === 0) s.itemId = null;
        }
      }
      if (remaining > 0) return false;
    }

    // 2. Simulate additions
    for (const out of produceItems) {
      if (!isValidItemId(out.itemId) || !isValidPositiveInt(out.quantity)) {
        return false;
      }
      const maxStack = getItemDefinition(out.itemId).maxStack;
      let remaining = out.quantity;
      for (let i = 0; i < simSlots.length && remaining > 0; i++) {
        const s = simSlots[i];
        if (s.itemId === out.itemId && s.quantity < maxStack) {
          const add = Math.min(maxStack - s.quantity, remaining);
          s.quantity += add;
          remaining -= add;
        }
      }
      for (let i = 0; i < simSlots.length && remaining > 0; i++) {
        const s = simSlots[i];
        if (isSlotEmpty(s)) {
          const add = Math.min(maxStack, remaining);
          s.itemId = out.itemId;
          s.quantity = add;
          remaining -= add;
        }
      }
      if (remaining > 0) return false;
    }

    return true;
  }

  /**
   * Adds `quantity` of `itemId`. When `allowPartial` is false (default), fails atomically
   * without mutating inventory if the full quantity does not fit.
   */
  public addItem(
    itemId: ItemId,
    quantity: number,
    allowPartial = false
  ): AddItemResult {
    if (!isValidItemId(itemId)) {
      return { ok: false, added: 0, remainder: 0, reason: 'Unknown item' };
    }
    if (!isValidPositiveInt(quantity)) {
      return {
        ok: false,
        added: 0,
        remainder: 0,
        reason: 'Quantity must be a positive integer',
      };
    }

    const capacity = this.getCapacityFor(itemId);
    if (capacity === 0 || (!allowPartial && capacity < quantity)) {
      this.events.emitInventoryFull({
        itemId,
        requestedQuantity: quantity,
        addedQuantity: 0,
        rejectedQuantity: quantity,
      });
      return {
        ok: false,
        added: 0,
        remainder: quantity,
        reason: 'Inventory full',
      };
    }

    const maxStack = getItemDefinition(itemId).maxStack;
    let remaining = quantity;

    // Pass 1: Fill existing stacks of the same item (hotbar first, then backpack)
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot.itemId === itemId && slot.quantity < maxStack) {
        const add = Math.min(maxStack - slot.quantity, remaining);
        slot.quantity += add;
        remaining -= add;
      }
    }

    // Pass 2: Fill empty slots (hotbar first, then backpack)
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      const slot = this.slots[i];
      if (isSlotEmpty(slot)) {
        const add = Math.min(maxStack, remaining);
        slot.itemId = itemId;
        slot.quantity = add;
        remaining -= add;
      }
    }

    const added = quantity - remaining;
    if (added > 0) {
      this.events.emitItemAdded({
        itemId,
        quantity: added,
        remainingQuantity: this.getItemCount(itemId),
      });
      this.events.emitChanged();
    }

    if (remaining > 0) {
      this.events.emitInventoryFull({
        itemId,
        requestedQuantity: quantity,
        addedQuantity: added,
        rejectedQuantity: remaining,
      });
    }

    return {
      ok: remaining === 0,
      added,
      remainder: remaining,
      reason: remaining > 0 ? 'Inventory full' : undefined,
    };
  }

  /**
   * Atomically removes `quantity` of `itemId` across inventory slots (consumes backpack first
   * to keep hotbar stacks populated where possible). Fails cleanly without mutation if insufficient.
   */
  public removeItem(itemId: ItemId, quantity: number): RemoveItemResult {
    if (!isValidItemId(itemId)) {
      return { ok: false, removed: 0, reason: 'Unknown item' };
    }
    if (!isValidPositiveInt(quantity)) {
      return {
        ok: false,
        removed: 0,
        reason: 'Quantity must be a positive integer',
      };
    }
    if (!this.hasItem(itemId, quantity)) {
      return { ok: false, removed: 0, reason: 'Insufficient items' };
    }

    let remaining = quantity;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.slots[i];
      if (slot.itemId === itemId && slot.quantity > 0) {
        const take = Math.min(slot.quantity, remaining);
        slot.quantity -= take;
        remaining -= take;
        if (slot.quantity === 0) {
          slot.itemId = null;
        }
      }
    }

    this.events.emitItemRemoved({
      itemId,
      quantity,
      remainingQuantity: this.getItemCount(itemId),
    });
    this.events.emitChanged();
    return { ok: true, removed: quantity };
  }

  /**
   * Consumes `quantity` strictly from a specific slot index (used for hotbar building & consumable use).
   */
  public removeFromSlot(slotIndex: number, quantity: number): RemoveItemResult {
    if (
      !Number.isInteger(slotIndex) ||
      slotIndex < 0 ||
      slotIndex >= this.totalSlots
    ) {
      return { ok: false, removed: 0, reason: 'Invalid slot index' };
    }
    if (!isValidPositiveInt(quantity)) {
      return {
        ok: false,
        removed: 0,
        reason: 'Quantity must be a positive integer',
      };
    }

    const slot = this.slots[slotIndex];
    if (isSlotEmpty(slot) || slot.itemId === null || slot.quantity < quantity) {
      return { ok: false, removed: 0, reason: 'Insufficient items in slot' };
    }

    const itemId = slot.itemId;
    slot.quantity -= quantity;
    if (slot.quantity === 0) {
      slot.itemId = null;
    }

    this.events.emitItemRemoved({
      itemId,
      quantity,
      remainingQuantity: this.getItemCount(itemId),
    });
    this.events.emitChanged();
    return { ok: true, removed: quantity };
  }

  /**
   * Moves, merges, or swaps items between two inventory slots without duplicating or losing items.
   */
  public transferSlot(fromIndex: number, toIndex: number): SlotActionResult {
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      fromIndex >= this.totalSlots ||
      toIndex < 0 ||
      toIndex >= this.totalSlots
    ) {
      return { ok: false, reason: 'Invalid slot index' };
    }
    if (fromIndex === toIndex) {
      return { ok: true };
    }

    const from = this.slots[fromIndex];
    const to = this.slots[toIndex];
    if (isSlotEmpty(from) || from.itemId === null) {
      return { ok: false, reason: 'Source slot is empty' };
    }

    // Case 1: Empty destination -> move whole stack
    if (isSlotEmpty(to) || to.itemId === null) {
      to.itemId = from.itemId;
      to.quantity = from.quantity;
      from.itemId = null;
      from.quantity = 0;
      this.events.emitChanged();
      return { ok: true };
    }

    // Case 2: Matching item -> merge up to maxStack
    if (to.itemId === from.itemId) {
      const maxStack = getItemDefinition(to.itemId).maxStack;
      const space = maxStack - to.quantity;
      if (space > 0) {
        const moved = Math.min(space, from.quantity);
        to.quantity += moved;
        from.quantity -= moved;
        if (from.quantity === 0) {
          from.itemId = null;
        }
        this.events.emitChanged();
        return { ok: true };
      }
    }

    // Case 3: Different items or full matching stack -> clean swap
    const tempId = to.itemId;
    const tempQty = to.quantity;
    to.itemId = from.itemId;
    to.quantity = from.quantity;
    from.itemId = tempId;
    from.quantity = tempQty;
    this.events.emitChanged();
    return { ok: true };
  }

  /**
   * Splits half of a stack (rounded down, minimum 1) into a specific empty target slot
   * or the first available empty slot if `targetIndex` is omitted.
   */
  public splitSlot(
    fromIndex: number,
    targetIndex?: number
  ): SlotActionResult {
    if (
      !Number.isInteger(fromIndex) ||
      fromIndex < 0 ||
      fromIndex >= this.totalSlots
    ) {
      return { ok: false, reason: 'Invalid source slot' };
    }
    const from = this.slots[fromIndex];
    if (isSlotEmpty(from) || from.itemId === null || from.quantity < 2) {
      return { ok: false, reason: 'Stack too small to split' };
    }

    let destIndex = -1;
    if (targetIndex !== undefined) {
      if (
        !Number.isInteger(targetIndex) ||
        targetIndex < 0 ||
        targetIndex >= this.totalSlots ||
        targetIndex === fromIndex
      ) {
        return { ok: false, reason: 'Invalid destination slot' };
      }
      if (!isSlotEmpty(this.slots[targetIndex])) {
        return { ok: false, reason: 'Destination slot is occupied' };
      }
      destIndex = targetIndex;
    } else {
      destIndex = this.slots.findIndex((s) => isSlotEmpty(s));
      if (destIndex === -1) {
        return { ok: false, reason: 'No empty slot to split stack' };
      }
    }

    const splitQty = Math.floor(from.quantity / 2);
    from.quantity -= splitQty;
    this.slots[destIndex].itemId = from.itemId;
    this.slots[destIndex].quantity = splitQty;
    this.events.emitChanged();
    return { ok: true };
  }

  /**
   * Finds a slot containing `itemId`. Searches hotbar first, then backpack.
   */
  public findSlotWithItem(itemId: ItemId): number {
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].itemId === itemId && this.slots[i].quantity > 0) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Selects `itemId` onto the hotbar (used by middle-click pick block).
   * If already in hotbar, selects that slot; if in backpack, swaps into the active hotbar slot.
   */
  public selectOrEquipHotbarItem(itemId: ItemId): number | null {
    const slotIdx = this.findSlotWithItem(itemId);
    if (slotIdx === -1) return null;
    if (slotIdx < this.hotbarSize) {
      return this.selectHotbarSlot(slotIdx);
    }
    const targetHotbar = this.selectedHotbarSlot;
    this.transferSlot(slotIdx, targetHotbar);
    return targetHotbar;
  }

  public clear(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].itemId = null;
      this.slots[i].quantity = 0;
    }
    this.selectedHotbarSlot = 0;
    this.events.emitChanged();
  }

  public serialize(): SerializedInventory {
    return {
      version: 1,
      hotbarSize: this.hotbarSize,
      backpackSize: this.backpackSize,
      selectedHotbarSlot: this.selectedHotbarSlot,
      slots: this.slots.map((s) => ({
        itemId: s.itemId,
        quantity: s.quantity,
      })),
    };
  }

  public deserialize(data: SerializedInventory): boolean {
    if (!data || data.version !== 1 || !Array.isArray(data.slots)) {
      return false;
    }
    const nextSlots: InventorySlot[] = Array.from(
      { length: this.totalSlots },
      (_, i) => createEmptySlot(i)
    );
    const limit = Math.min(this.totalSlots, data.slots.length);
    for (let i = 0; i < limit; i++) {
      const raw = data.slots[i];
      if (!raw || raw.itemId === null) continue;
      if (!isValidItemId(raw.itemId) || !isValidPositiveInt(raw.quantity)) {
        return false;
      }
      const maxStack = getItemDefinition(raw.itemId).maxStack;
      if (raw.quantity > maxStack) {
        return false;
      }
      nextSlots[i].itemId = raw.itemId;
      nextSlots[i].quantity = raw.quantity;
    }

    for (let i = 0; i < this.totalSlots; i++) {
      this.slots[i].itemId = nextSlots[i].itemId;
      this.slots[i].quantity = nextSlots[i].quantity;
    }
    this.selectedHotbarSlot =
      ((Math.floor(data.selectedHotbarSlot || 0) % this.hotbarSize) +
        this.hotbarSize) %
      this.hotbarSize;
    this.events.emitChanged();
    return true;
  }
}
