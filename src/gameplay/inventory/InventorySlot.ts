import { ItemId } from './ItemTypes';

export interface InventorySlot {
  readonly index: number;
  itemId: ItemId | null;
  quantity: number;
}

export function createEmptySlot(index: number): InventorySlot {
  return {
    index,
    itemId: null,
    quantity: 0,
  };
}

export function cloneSlot(slot: InventorySlot): InventorySlot {
  return {
    index: slot.index,
    itemId: slot.itemId,
    quantity: slot.quantity,
  };
}

export function isSlotEmpty(slot: InventorySlot): boolean {
  return slot.itemId === null || slot.quantity <= 0;
}
