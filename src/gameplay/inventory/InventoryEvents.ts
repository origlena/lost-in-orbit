import { ItemId } from './ItemTypes';

export interface InventoryItemEvent {
  itemId: ItemId;
  quantity: number;
  remainingQuantity: number;
}

export interface InventoryFullEvent {
  itemId: ItemId;
  requestedQuantity: number;
  addedQuantity: number;
  rejectedQuantity: number;
}

type ChangedListener = () => void;
type ItemEventListener = (event: InventoryItemEvent) => void;
type FullListener = (event: InventoryFullEvent) => void;

export class InventoryEventBus {
  private readonly changedListeners = new Set<ChangedListener>();
  private readonly addedListeners = new Set<ItemEventListener>();
  private readonly removedListeners = new Set<ItemEventListener>();
  private readonly fullListeners = new Set<FullListener>();

  public onChanged(listener: ChangedListener): () => void {
    this.changedListeners.add(listener);
    return () => this.changedListeners.delete(listener);
  }

  public onItemAdded(listener: ItemEventListener): () => void {
    this.addedListeners.add(listener);
    return () => this.addedListeners.delete(listener);
  }

  public onItemRemoved(listener: ItemEventListener): () => void {
    this.removedListeners.add(listener);
    return () => this.removedListeners.delete(listener);
  }

  public onInventoryFull(listener: FullListener): () => void {
    this.fullListeners.add(listener);
    return () => this.fullListeners.delete(listener);
  }

  public emitChanged(): void {
    for (const l of this.changedListeners) l();
  }

  public emitItemAdded(event: InventoryItemEvent): void {
    for (const l of this.addedListeners) l(event);
  }

  public emitItemRemoved(event: InventoryItemEvent): void {
    for (const l of this.removedListeners) l(event);
  }

  public emitInventoryFull(event: InventoryFullEvent): void {
    for (const l of this.fullListeners) l(event);
  }

  public clear(): void {
    this.changedListeners.clear();
    this.addedListeners.clear();
    this.removedListeners.clear();
    this.fullListeners.clear();
  }
}
