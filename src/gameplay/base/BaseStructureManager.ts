import { Vec3 } from '../../engine/types';
import { StaticBoxCollider } from '../../world/LandingPodProp';
import {
  chunkKey,
  parseChunkKey,
  worldToChunkCoord,
} from '../../world/VoxelCoordinates';
import { InventorySlot, isSlotEmpty } from '../inventory/InventorySlot';
import { InventorySystem } from '../inventory/InventorySystem';
import { SerializedInventory } from '../inventory/ItemTypes';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import {
  BasePlacementSink,
  BasePlacementSystem,
  BaseWorldQuery,
  buildStructureColliders,
  getRotatedFootprint,
  normalizeQuarterTurns,
} from './BasePlacementSystem';
import {
  BaseRegistry,
  STORAGE_CONTAINER_INTERACTION_RADIUS,
  STORAGE_CONTAINER_SLOTS,
} from './BaseRegistry';
import {
  BasePlacementResult,
  BasePowerState,
  BaseStructureId,
  PlacedBaseStructure,
  StorageTransferResult,
} from './BaseTypes';
import { PowerGridSystem } from './PowerGridSystem';

type BaseChangeListener = () => void;

/**
 * Authoritative manager for placed base structures, chunk-streaming visibility tracking,
 * Storage Container inventories with atomic player transfers, PowerGridSystem updates,
 * and Habitat Module SafeZoneManager synchronization.
 */
export class BaseStructureManager implements BasePlacementSink {
  public readonly registry: BaseRegistry;
  public readonly placement: BasePlacementSystem;
  public readonly power: PowerGridSystem;

  private readonly safeZones: SafeZoneManager | null;
  private readonly structures: PlacedBaseStructure[] = [];
  private readonly structureById = new Map<string, PlacedBaseStructure>();
  private readonly storageInventories = new Map<string, InventorySystem>();
  private readonly listeners = new Set<BaseChangeListener>();
  private nextIdCounter = 1;

  constructor(
    safeZones: SafeZoneManager | null = null,
    registry: BaseRegistry = new BaseRegistry()
  ) {
    this.registry = registry;
    this.placement = new BasePlacementSystem(registry);
    this.power = new PowerGridSystem(registry);
    this.safeZones = safeZones;
  }

  public onChange(listener: BaseChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getStructures(): PlacedBaseStructure[] {
    return this.structures;
  }

  public getStructureById(id: string): PlacedBaseStructure | null {
    return this.structureById.get(id) ?? null;
  }

  public getStructureCount(): number {
    return this.structures.length;
  }

  public getPowerState(): BasePowerState {
    return this.power.getState();
  }

  public placeStructure(
    structureId: BaseStructureId,
    rawOrigin: Vec3,
    rotationQuarterTurns: number,
    playerPos: Vec3,
    inventory: InventorySystem,
    world: BaseWorldQuery
  ): BasePlacementResult {
    return this.placement.placeStructure(
      structureId,
      rawOrigin,
      rotationQuarterTurns,
      playerPos,
      inventory,
      world,
      this
    );
  }

  public registerPlacedStructure(
    type: BaseStructureId,
    origin: Vec3,
    rotationQuarterTurns: number,
    bounds: StaticBoxCollider,
    colliders: StaticBoxCollider[],
    occupiedCells: Vec3[],
    chunkKeys: string[]
  ): PlacedBaseStructure {
    const id = `struct-${this.nextIdCounter++}`;
    const def = this.registry.getById(type);
    const safeZoneId =
      type === BaseStructureId.HABITAT_MODULE ? `habitat-${id}` : undefined;

    const placed: PlacedBaseStructure = {
      id,
      type,
      origin: { ...origin },
      rotationQuarterTurns,
      bounds: { ...bounds },
      colliders: colliders.map((c) => ({ ...c })),
      occupiedCells: occupiedCells.map((c) => ({ ...c })),
      chunkKeys: [...chunkKeys],
      isChunkActive: true,
      isPowered: false,
      safeZoneId,
    };

    this.structures.push(placed);
    this.structureById.set(id, placed);

    if (type === BaseStructureId.STORAGE_CONTAINER) {
      const containerInv = new InventorySystem({
        hotbarSize: def?.storageSlots ?? STORAGE_CONTAINER_SLOTS,
        backpackSize: 0,
      });
      this.storageInventories.set(id, containerInv);
    }

    if (
      type === BaseStructureId.HABITAT_MODULE &&
      this.safeZones &&
      safeZoneId &&
      def
    ) {
      const centerX = (bounds.minX + bounds.maxX) * 0.5;
      const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;
      this.safeZones.registerZone({
        id: safeZoneId,
        name: 'Habitat Module Life Support',
        center: { x: centerX, y: bounds.minY, z: centerZ },
        radius: def.safeZoneRadius,
        verticalRange: 5.5,
        active: false, // Activated strictly when PowerGridSystem confirms sufficient power
        providesRefill: true,
      });
    }

    this.recomputePowerAndSafeZones();
    this.emitChange();
    return placed;
  }

  /**
   * Removes a placed base structure by ID (e.g., for testing deactivation or teardown),
   * updating power grid and safe zones immediately.
   */
  public removeStructure(id: string): boolean {
    const idx = this.structures.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const [removed] = this.structures.splice(idx, 1);
    this.structureById.delete(id);
    this.storageInventories.delete(id);
    if (removed.safeZoneId && this.safeZones) {
      this.safeZones.removeZone(removed.safeZoneId);
    }
    this.recomputePowerAndSafeZones();
    this.emitChange();
    return true;
  }

  /**
   * Re-evaluates base power grid and synchronizes every Habitat Module's SafeZoneManager active flag.
   */
  public recomputePowerAndSafeZones(): void {
    this.power.evaluate(this.structures);
    if (this.safeZones) {
      for (let i = 0; i < this.structures.length; i++) {
        const s = this.structures[i];
        if (s.safeZoneId) {
          this.safeZones.setZoneActive(s.safeZoneId, s.isPowered);
        }
      }
    }
  }

  /**
   * Synchronizes placed structure visibility/active flags with ChunkStreamer loaded chunks.
   * Preserves all structure state (storage contents, power, habitats) across chunk unload/reload.
   */
  public syncLoadedChunks(
    isChunkLoaded: (cx: number, cz: number) => boolean
  ): boolean {
    let anyChanged = false;
    for (let i = 0; i < this.structures.length; i++) {
      const s = this.structures[i];
      let active = false;
      for (let k = 0; k < s.chunkKeys.length; k++) {
        const coord = parseChunkKey(s.chunkKeys[k]);
        if (isChunkLoaded(coord.x, coord.z)) {
          active = true;
          break;
        }
      }
      if (s.isChunkActive !== active) {
        s.isChunkActive = active;
        anyChanged = true;
      }
    }
    if (anyChanged) {
      this.emitChange();
    }
    return anyChanged;
  }

  /**
   * Returns active physics colliders for all base structures in currently loaded chunks.
   */
  public getActiveColliders(): StaticBoxCollider[] {
    const out: StaticBoxCollider[] = [];
    for (let i = 0; i < this.structures.length; i++) {
      const s = this.structures[i];
      if (!s.isChunkActive) continue;
      for (let j = 0; j < s.colliders.length; j++) {
        out.push(s.colliders[j]);
      }
    }
    return out;
  }

  /**
   * Finds the nearest interactive Storage Container within interaction radius of the player.
   */
  public findNearestStorageContainer(
    playerPos: Vec3,
    maxDistance = STORAGE_CONTAINER_INTERACTION_RADIUS
  ): { structure: PlacedBaseStructure; distance: number } | null {
    let best: PlacedBaseStructure | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.structures.length; i++) {
      const s = this.structures[i];
      if (!s.isChunkActive || s.type !== BaseStructureId.STORAGE_CONTAINER) {
        continue;
      }
      const cx = (s.bounds.minX + s.bounds.maxX) * 0.5;
      const cy = (s.bounds.minY + s.bounds.maxY) * 0.5;
      const cz = (s.bounds.minZ + s.bounds.maxZ) * 0.5;
      const d = Math.hypot(
        cx - playerPos.x,
        cy - (playerPos.y + 0.8),
        cz - playerPos.z
      );
      if (d <= maxDistance && d < bestDist) {
        best = s;
        bestDist = d;
      }
    }

    return best
      ? { structure: best, distance: Math.round(bestDist * 10) / 10 }
      : null;
  }

  public getContainerInventory(containerId: string): InventorySystem | null {
    return this.storageInventories.get(containerId) ?? null;
  }

  public getContainerSlots(containerId: string): InventorySlot[] {
    const inv = this.storageInventories.get(containerId);
    return inv ? inv.getAllSlots() : [];
  }

  public getContainerUsedSlots(containerId: string): number {
    const inv = this.storageInventories.get(containerId);
    if (!inv) return 0;
    return inv.getAllSlots().filter((s) => !isSlotEmpty(s)).length;
  }

  /**
   * Atomically transfers a stack (or requested quantity) from a player inventory slot into
   * a Storage Container. Never duplicates or deletes items on partial fit or failure.
   */
  public transferPlayerToContainer(
    playerInventory: InventorySystem,
    playerSlotIndex: number,
    containerId: string,
    requestedQuantity?: number
  ): StorageTransferResult {
    const containerInv = this.storageInventories.get(containerId);
    if (!containerInv) {
      return { ok: false, movedQuantity: 0, reason: 'Storage container not found' };
    }
    const sourceSlot = playerInventory.getSlot(playerSlotIndex);
    if (!sourceSlot || !sourceSlot.itemId || sourceSlot.quantity < 1) {
      return { ok: false, movedQuantity: 0, reason: 'Player slot is empty' };
    }

    const qty =
      requestedQuantity !== undefined
        ? Math.min(sourceSlot.quantity, requestedQuantity)
        : sourceSlot.quantity;
    if (!Number.isInteger(qty) || qty < 1) {
      return { ok: false, movedQuantity: 0, reason: 'Invalid transfer quantity' };
    }

    const capacity = containerInv.getCapacityFor(sourceSlot.itemId);
    if (capacity <= 0) {
      return { ok: false, movedQuantity: 0, reason: 'Storage container is full' };
    }

    const moveQty = Math.min(qty, capacity);
    const playerBackup = playerInventory.serialize();
    const containerBackup = containerInv.serialize();

    const removed = playerInventory.removeFromSlot(playerSlotIndex, moveQty);
    if (!removed.ok) {
      return {
        ok: false,
        movedQuantity: 0,
        reason: removed.reason ?? 'Unable to remove item from cargo',
      };
    }

    const added = containerInv.addItem(sourceSlot.itemId, moveQty, false);
    if (!added.ok) {
      playerInventory.deserialize(playerBackup);
      containerInv.deserialize(containerBackup);
      return {
        ok: false,
        movedQuantity: 0,
        reason: added.reason ?? 'Storage container full',
      };
    }

    this.emitChange();
    return { ok: true, movedQuantity: moveQty };
  }

  /**
   * Atomically transfers a stack (or requested quantity) from a Storage Container slot
   * back into the player's inventory without duplication or item loss.
   */
  public transferContainerToPlayer(
    containerId: string,
    containerSlotIndex: number,
    playerInventory: InventorySystem,
    requestedQuantity?: number
  ): StorageTransferResult {
    const containerInv = this.storageInventories.get(containerId);
    if (!containerInv) {
      return { ok: false, movedQuantity: 0, reason: 'Storage container not found' };
    }
    const sourceSlot = containerInv.getSlot(containerSlotIndex);
    if (!sourceSlot || !sourceSlot.itemId || sourceSlot.quantity < 1) {
      return { ok: false, movedQuantity: 0, reason: 'Container slot is empty' };
    }

    const qty =
      requestedQuantity !== undefined
        ? Math.min(sourceSlot.quantity, requestedQuantity)
        : sourceSlot.quantity;
    if (!Number.isInteger(qty) || qty < 1) {
      return { ok: false, movedQuantity: 0, reason: 'Invalid transfer quantity' };
    }

    const capacity = playerInventory.getCapacityFor(sourceSlot.itemId);
    if (capacity <= 0) {
      return { ok: false, movedQuantity: 0, reason: 'Player cargo is full' };
    }

    const moveQty = Math.min(qty, capacity);
    const playerBackup = playerInventory.serialize();
    const containerBackup = containerInv.serialize();

    const removed = containerInv.removeFromSlot(containerSlotIndex, moveQty);
    if (!removed.ok) {
      return {
        ok: false,
        movedQuantity: 0,
        reason: removed.reason ?? 'Unable to take item from storage',
      };
    }

    const added = playerInventory.addItem(sourceSlot.itemId, moveQty, false);
    if (!added.ok) {
      playerInventory.deserialize(playerBackup);
      containerInv.deserialize(containerBackup);
      return {
        ok: false,
        movedQuantity: 0,
        reason: added.reason ?? 'Player cargo is full',
      };
    }

    this.emitChange();
    return { ok: true, movedQuantity: moveQty };
  }

  public exportSerializedStructures(): Array<{
    id: string;
    type: BaseStructureId;
    origin: Vec3;
    rotationQuarterTurns: number;
    isPowered: boolean;
  }> {
    return this.structures.map((s) => ({
      id: s.id,
      type: s.type,
      origin: { x: s.origin.x, y: s.origin.y, z: s.origin.z },
      rotationQuarterTurns: s.rotationQuarterTurns,
      isPowered: s.isPowered,
    }));
  }

  public exportSerializedStorages(): Array<{
    structureId: string;
    capacity: number;
    inventory: SerializedInventory;
  }> {
    const out: Array<{
      structureId: string;
      capacity: number;
      inventory: SerializedInventory;
    }> = [];
    for (const [structureId, inv] of this.storageInventories.entries()) {
      out.push({
        structureId,
        capacity: inv.totalSlots,
        inventory: inv.serialize(),
      });
    }
    return out;
  }

  /**
   * Restores placed base structures and storage containers atomically with exact preserved IDs,
   * deterministic bounds/colliders, Habitat safe zones, and recalculated PowerGrid state.
   */
  public restoreFromSnapshot(
    records: ReadonlyArray<{
      id: string;
      type: BaseStructureId;
      origin: Vec3;
      rotationQuarterTurns: number;
    }>,
    storageRecords: ReadonlyArray<{
      structureId: string;
      capacity: number;
      inventory: SerializedInventory;
    }>,
    isChunkLoaded: (cx: number, cz: number) => boolean
  ): void {
    if (this.safeZones) {
      for (const s of this.structures) {
        if (s.safeZoneId) {
          this.safeZones.removeZone(s.safeZoneId);
        }
      }
    }
    this.structures.length = 0;
    this.structureById.clear();
    this.storageInventories.clear();

    const storageByStructureId = new Map<
      string,
      { capacity: number; inventory: SerializedInventory }
    >();
    for (let i = 0; i < storageRecords.length; i++) {
      const sr = storageRecords[i];
      storageByStructureId.set(sr.structureId, {
        capacity: sr.capacity,
        inventory: sr.inventory,
      });
    }

    let maxNumericId = 0;

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const def = this.registry.getById(rec.type);
      if (!def) continue;

      const match = /^struct-(\d+)$/.exec(rec.id);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNumericId) {
          maxNumericId = parsed;
        }
      }

      const rot = normalizeQuarterTurns(rec.rotationQuarterTurns);
      const origin: Vec3 = {
        x: Math.floor(rec.origin.x),
        y: Math.round(rec.origin.y * 100) / 100,
        z: Math.floor(rec.origin.z),
      };
      const fp = getRotatedFootprint(def, rot);
      const bounds: StaticBoxCollider = {
        minX: origin.x,
        maxX: origin.x + fp.width,
        minY: origin.y,
        maxY: origin.y + fp.height,
        minZ: origin.z,
        maxZ: origin.z + fp.depth,
      };
      const colliders = buildStructureColliders(def, origin, rot);

      const occupiedCells: Vec3[] = [];
      const chunkKeySet = new Set<string>();
      for (let dy = 0; dy < fp.height; dy++) {
        for (let dz = 0; dz < fp.depth; dz++) {
          for (let dx = 0; dx < fp.width; dx++) {
            const cx = origin.x + dx;
            const cy = Math.floor(origin.y) + dy;
            const cz = origin.z + dz;
            occupiedCells.push({ x: cx, y: cy, z: cz });
            chunkKeySet.add(
              chunkKey(worldToChunkCoord(cx), worldToChunkCoord(cz))
            );
          }
        }
      }
      const chunkKeys = Array.from(chunkKeySet);

      let isChunkActive = false;
      for (let k = 0; k < chunkKeys.length; k++) {
        const coord = parseChunkKey(chunkKeys[k]);
        if (isChunkLoaded(coord.x, coord.z)) {
          isChunkActive = true;
          break;
        }
      }

      const safeZoneId =
        rec.type === BaseStructureId.HABITAT_MODULE
          ? `habitat-${rec.id}`
          : undefined;

      const placed: PlacedBaseStructure = {
        id: rec.id,
        type: rec.type,
        origin,
        rotationQuarterTurns: rot,
        bounds,
        colliders,
        occupiedCells,
        chunkKeys,
        isChunkActive,
        isPowered: false,
        safeZoneId,
      };

      this.structures.push(placed);
      this.structureById.set(rec.id, placed);

      if (rec.type === BaseStructureId.STORAGE_CONTAINER) {
        const savedStorage = storageByStructureId.get(rec.id);
        const slotCount =
          savedStorage?.capacity ?? def.storageSlots ?? STORAGE_CONTAINER_SLOTS;
        const containerInv = new InventorySystem({
          hotbarSize: slotCount,
          backpackSize: 0,
        });
        if (savedStorage) {
          containerInv.deserialize(savedStorage.inventory);
        }
        this.storageInventories.set(rec.id, containerInv);
      }

      if (
        rec.type === BaseStructureId.HABITAT_MODULE &&
        this.safeZones &&
        safeZoneId
      ) {
        const centerX = (bounds.minX + bounds.maxX) * 0.5;
        const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;
        this.safeZones.registerZone({
          id: safeZoneId,
          name: 'Habitat Module Life Support',
          center: { x: centerX, y: bounds.minY, z: centerZ },
          radius: def.safeZoneRadius,
          verticalRange: 5.5,
          active: false,
          providesRefill: true,
        });
      }
    }

    this.nextIdCounter = Math.max(1, maxNumericId + 1);
    this.recomputePowerAndSafeZones();
    this.emitChange();
  }

  public clear(): void {
    if (this.safeZones) {
      for (const s of this.structures) {
        if (s.safeZoneId) {
          this.safeZones.removeZone(s.safeZoneId);
        }
      }
    }
    this.structures.length = 0;
    this.structureById.clear();
    this.storageInventories.clear();
    this.nextIdCounter = 1;
    this.recomputePowerAndSafeZones();
    this.emitChange();
  }
}
