import { Vec3 } from '../../engine/types';
import { StaticBoxCollider } from '../../world/LandingPodProp';
import { InventorySlot } from '../inventory/InventorySlot';
import { ItemId } from '../inventory/ItemTypes';

export enum BaseStructureId {
  BASE_FLOOR = 'base_floor',
  BASE_WALL = 'base_wall',
  BASE_DOORWAY = 'base_doorway',
  STORAGE_CONTAINER = 'storage_container',
  SOLAR_GENERATOR = 'solar_generator',
  HABITAT_MODULE = 'habitat_module',
  FUEL_CELL_STATION = 'fuel_cell_station',
}

export interface StructureIngredient {
  itemId: ItemId;
  quantity: number;
}

export interface BaseStructureDefinition {
  id: BaseStructureId;
  name: string;
  shortName: string;
  description: string;
  /** Footprint dimensions in integer voxel grid units (X, Y, Z) at rotation 0. */
  footprint: { width: number; height: number; depth: number };
  /** Exact top height for walkable floor decks when stacking structures on top. */
  walkableTopOffset?: number;
  ingredients: readonly StructureIngredient[];
  powerProduced: number;
  powerConsumed: number;
  storageSlots: number;
  safeZoneRadius: number;
}

export interface PlacedBaseStructure {
  id: string;
  type: BaseStructureId;
  /** Integer world grid origin (minX, minY, minZ corner). */
  origin: Vec3;
  /** Rotation in 90-degree increments (0..3). */
  rotationQuarterTurns: number;
  /** World-space bounds covering the full structure. */
  bounds: StaticBoxCollider;
  /** Solid physics colliders (e.g. doorway jambs or habitat walls leave open walkable passage). */
  colliders: StaticBoxCollider[];
  /** Occupied integer voxel grid cells. */
  occupiedCells: Vec3[];
  /** Chunk keys touched by this structure's footprint (supports cross-chunk structures). */
  chunkKeys: string[];
  /** True when at least one chunk in this structure's footprint is currently loaded. */
  isChunkActive: boolean;
  /** Power state evaluated by PowerGridSystem (true for passive structures or powered consumers/producers). */
  isPowered: boolean;
  /** SafeZoneManager zone ID for Habitat Modules. */
  safeZoneId?: string;
}

export interface BasePlacementValidation {
  canPlace: boolean;
  geometryValid: boolean;
  hasResources: boolean;
  reason?: string;
  origin: Vec3;
  rotationQuarterTurns: number;
  bounds: StaticBoxCollider;
  occupiedCells: Vec3[];
  chunkKeys: string[];
}

export interface BasePlacementResult {
  ok: boolean;
  structure?: PlacedBaseStructure;
  reason?: string;
  message: string;
}

export interface BasePowerState {
  totalGenerated: number;
  totalConsumed: number;
  totalDemand: number;
  netPower: number;
  generatorCount: number;
  activeHabitatCount: number;
  totalHabitatCount: number;
  activeFuelStationCount?: number;
  totalFuelStationCount?: number;
}

export interface StorageTransferResult {
  ok: boolean;
  movedQuantity: number;
  reason?: string;
}

export interface StorageHudState {
  isOpen: boolean;
  containerId: string | null;
  containerName: string;
  capacity: number;
  usedSlots: number;
  slots: InventorySlot[];
}

export interface BaseHudState {
  buildMode: boolean;
  selectedStructureId: BaseStructureId;
  rotationQuarterTurns: number;
  canPlacePreview: boolean;
  previewReason: string | null;
  structureCount: number;
  power: BasePowerState;
}
