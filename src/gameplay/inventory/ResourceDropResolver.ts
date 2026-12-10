import { VoxelBlockType } from '../../world/VoxelTypes';
import { BlockMinedEvent } from '../../world/WorldEvents';
import { getItemDefinition } from './ItemRegistry';
import { InventorySystem } from './InventorySystem';
import { ItemId } from './ItemTypes';

export interface ResourceDropDefinition {
  itemId: ItemId;
  quantity: number;
}

export interface ResourceCollectionResult {
  collected: boolean;
  itemId: ItemId | null;
  itemName: string | null;
  quantity: number;
  inventoryFull: boolean;
}

/**
 * Data-driven block-to-resource drop table mapped strictly to real world voxel types.
 */
export const BLOCK_DROP_TABLE: Readonly<
  Partial<Record<VoxelBlockType, ResourceDropDefinition>>
> = {
  [VoxelBlockType.REGOLITH]: {
    itemId: ItemId.REGOLITH_BLOCK,
    quantity: 1,
  },
  [VoxelBlockType.BASALT]: {
    itemId: ItemId.BASALT_BLOCK,
    quantity: 1,
  },
  [VoxelBlockType.OBSIDIAN]: {
    itemId: ItemId.OBSIDIAN_BLOCK,
    quantity: 1,
  },
  [VoxelBlockType.CRYSTAL_ORE]: {
    itemId: ItemId.AETHER_CRYSTAL,
    quantity: 1,
  },
  [VoxelBlockType.CRATER_DUST]: {
    itemId: ItemId.CRATER_DUST_BLOCK,
    quantity: 1,
  },
  [VoxelBlockType.ALLOY_PLATE]: {
    itemId: ItemId.ALLOY_PLATE_BLOCK,
    quantity: 1,
  },
};

export class ResourceDropResolver {
  private readonly dropTable: Partial<
    Record<VoxelBlockType, ResourceDropDefinition>
  >;

  constructor(
    customDrops: Partial<
      Record<VoxelBlockType, ResourceDropDefinition>
    > = BLOCK_DROP_TABLE
  ) {
    this.dropTable = { ...customDrops };
  }

  public resolveDrop(blockType: VoxelBlockType): ResourceDropDefinition | null {
    if (blockType === VoxelBlockType.AIR) return null;
    const drop = this.dropTable[blockType];
    if (!drop || !Number.isInteger(drop.quantity) || drop.quantity <= 0) {
      return null;
    }
    return { ...drop };
  }

  public canCollectBlock(
    blockType: VoxelBlockType,
    inventory: InventorySystem
  ): boolean {
    const drop = this.resolveDrop(blockType);
    if (!drop) return true;
    return inventory.canAddItem(drop.itemId, drop.quantity);
  }

  /**
   * Handles a WorldEvents BlockMinedEvent by resolving the resource drop and adding it
   * into the authoritative InventorySystem without silently discarding items on full inventory.
   */
  public collectFromMinedEvent(
    event: BlockMinedEvent,
    inventory: InventorySystem
  ): ResourceCollectionResult {
    const drop = this.resolveDrop(event.blockType);
    if (!drop) {
      return {
        collected: false,
        itemId: null,
        itemName: null,
        quantity: 0,
        inventoryFull: false,
      };
    }

    const def = getItemDefinition(drop.itemId);
    const res = inventory.addItem(drop.itemId, drop.quantity, false);
    if (!res.ok) {
      return {
        collected: false,
        itemId: drop.itemId,
        itemName: def.name,
        quantity: 0,
        inventoryFull: true,
      };
    }

    return {
      collected: true,
      itemId: drop.itemId,
      itemName: def.name,
      quantity: res.added,
      inventoryFull: false,
    };
  }
}
