import { Vec3 } from '../engine/types';
import { ChunkCoord } from './VoxelCoordinates';
import { VoxelBlockType } from './VoxelTypes';

export interface BlockMinedEvent {
  blockType: VoxelBlockType;
  blockName: string;
  worldPosition: Vec3;
  chunkCoordinate: ChunkCoord;
  timestamp: number;
}

export interface BlockPlacedEvent {
  blockType: VoxelBlockType;
  blockName: string;
  worldPosition: Vec3;
  chunkCoordinate: ChunkCoord;
  timestamp: number;
}

type MinedListener = (event: BlockMinedEvent) => void;
type PlacedListener = (event: BlockPlacedEvent) => void;

/**
 * UI-independent world resource event bus providing the Phase 2 inventory integration contract.
 */
export class WorldEventBus {
  private readonly minedListeners = new Set<MinedListener>();
  private readonly placedListeners = new Set<PlacedListener>();

  public onBlockMined(listener: MinedListener): () => void {
    this.minedListeners.add(listener);
    return () => {
      this.minedListeners.delete(listener);
    };
  }

  public onBlockPlaced(listener: PlacedListener): () => void {
    this.placedListeners.add(listener);
    return () => {
      this.placedListeners.delete(listener);
    };
  }

  public emitBlockMined(event: BlockMinedEvent): void {
    for (const listener of this.minedListeners) {
      listener(event);
    }
  }

  public emitBlockPlaced(event: BlockPlacedEvent): void {
    for (const listener of this.placedListeners) {
      listener(event);
    }
  }

  public clear(): void {
    this.minedListeners.clear();
    this.placedListeners.clear();
  }
}
