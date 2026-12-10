import { Vec3 } from '../../engine/types';
import { InventorySystem } from '../inventory/InventorySystem';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import {
  ShipRegistry,
  SPACECRAFT_SAFE_ZONE_ID,
  SPACECRAFT_SAFE_ZONE_RADIUS,
} from './ShipRegistry';
import { ShipState } from './ShipState';
import {
  ShipRepairResult,
  ShipRepairValidation,
  ShipSystemHudItem,
  ShipSystemId,
  ShipVisualState,
} from './ShipTypes';

type ShipRepairListener = (
  systemId: ShipSystemId,
  visualState: ShipVisualState
) => void;

/**
 * Pure atomic spacecraft repair system.
 * Validates distance, target validity, prerequisites, duplicate repair, and inventory ingredients,
 * consuming resources atomically only on valid repair and activating Life Support safe zone.
 */
export class ShipRepairSystem {
  public readonly registry: ShipRegistry;
  public readonly state: ShipState;

  private readonly safeZones: SafeZoneManager | null;
  private readonly listeners = new Set<ShipRepairListener>();
  private shipCenter: Vec3 | null = null;

  constructor(
    safeZones: SafeZoneManager | null = null,
    registry: ShipRegistry = new ShipRegistry()
  ) {
    this.registry = registry;
    this.state = new ShipState(registry);
    this.safeZones = safeZones;
  }

  public onRepairCompleted(listener: ShipRepairListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Registers the spacecraft's Life Support safe zone in an inactive state until repaired.
   * Never alters or interferes with the Landing Pod's independent safe zone.
   */
  public registerSpacecraftLocation(shipCenter: Vec3): void {
    this.shipCenter = { ...shipCenter };
    if (this.safeZones) {
      this.safeZones.registerZone({
        id: SPACECRAFT_SAFE_ZONE_ID,
        name: 'Spacecraft Life Support',
        center: { ...shipCenter },
        radius: SPACECRAFT_SAFE_ZONE_RADIUS,
        verticalRange: 6,
        active: this.state.isRepaired(ShipSystemId.LIFE_SUPPORT),
        providesRefill: true,
      });
    }
  }

  public getSpacecraftLocation(): Vec3 | null {
    return this.shipCenter ? { ...this.shipCenter } : null;
  }

  public validateRepair(
    systemId: ShipSystemId,
    inventory: InventorySystem,
    inInteractionRange: boolean
  ): ShipRepairValidation {
    const def = this.registry.getById(systemId);
    if (!def) {
      return {
        canRepair: false,
        status: 'locked',
        reason: 'Unknown spacecraft system',
        missingIngredients: [],
      };
    }

    const status = this.state.getStatus(systemId);
    if (status === 'repaired') {
      return {
        canRepair: false,
        status,
        reason: `${def.name} is already repaired`,
        missingIngredients: [],
      };
    }

    if (!inInteractionRange) {
      return {
        canRepair: false,
        status,
        reason: 'Move closer to the spacecraft to perform repairs',
        missingIngredients: [],
      };
    }

    if (status === 'locked' && def.prerequisite) {
      const prereqDef = this.registry.getById(def.prerequisite);
      return {
        canRepair: false,
        status,
        reason: `Repair ${prereqDef?.name ?? 'previous system'} first`,
        missingIngredients: [],
      };
    }

    const missingIngredients: ShipRepairValidation['missingIngredients'] = [];
    for (const ing of def.ingredients) {
      const available = inventory.getItemCount(ing.itemId);
      if (available < ing.quantity) {
        missingIngredients.push({
          itemId: ing.itemId,
          required: ing.quantity,
          available,
        });
      }
    }

    if (missingIngredients.length > 0) {
      return {
        canRepair: false,
        status,
        reason: 'Missing required repair materials',
        missingIngredients,
      };
    }

    return {
      canRepair: true,
      status,
      missingIngredients: [],
    };
  }

  /**
   * Executes an atomic repair transaction. On any validation or inventory failure,
   * rolls back inventory and leaves ShipState and visuals completely unchanged.
   */
  public attemptRepair(
    systemId: ShipSystemId,
    inventory: InventorySystem,
    inInteractionRange: boolean
  ): ShipRepairResult {
    const def = this.registry.getById(systemId);
    if (!def) {
      return {
        ok: false,
        systemId,
        reason: 'Unknown spacecraft system',
        message: 'Unknown spacecraft system',
        visualState: this.state.getVisualState(),
      };
    }

    const validation = this.validateRepair(
      systemId,
      inventory,
      inInteractionRange
    );
    if (!validation.canRepair) {
      const reason = validation.reason ?? 'Repair requirements not met';
      return {
        ok: false,
        systemId,
        reason,
        message: reason,
        visualState: this.state.getVisualState(),
      };
    }

    // Snapshot inventory for defensive atomic rollback
    const backup = inventory.serialize();
    for (const ing of def.ingredients) {
      const removed = inventory.removeItem(ing.itemId, ing.quantity);
      if (!removed.ok) {
        inventory.deserialize(backup);
        const reason = removed.reason ?? 'Failed to consume repair materials';
        return {
          ok: false,
          systemId,
          reason,
          message: reason,
          visualState: this.state.getVisualState(),
        };
      }
    }

    this.state.markRepaired(systemId);

    // Activate spacecraft breathable safe zone strictly after Life Support repair
    if (systemId === ShipSystemId.LIFE_SUPPORT && this.safeZones) {
      this.safeZones.setZoneActive(SPACECRAFT_SAFE_ZONE_ID, true);
    }

    const visualState = this.state.getVisualState();
    for (const listener of this.listeners) {
      listener(systemId, visualState);
    }

    return {
      ok: true,
      systemId,
      message: `${def.name} restored`,
      visualState,
    };
  }

  public getSystemsHudList(): ShipSystemHudItem[] {
    return this.registry.getAll().map((def) => {
      const prereq = def.prerequisite
        ? this.registry.getById(def.prerequisite)
        : null;
      return {
        id: def.id,
        name: def.name,
        description: def.description,
        unlockSummary: def.unlockSummary,
        status: this.state.getStatus(def.id),
        prerequisiteName: prereq?.name ?? null,
        ingredients: def.ingredients,
      };
    });
  }

  public restoreRepairedSystems(
    systems: ReadonlyArray<ShipSystemId>
  ): ShipVisualState {
    this.state.restoreRepairedSystems(systems);
    if (this.safeZones) {
      this.safeZones.setZoneActive(
        SPACECRAFT_SAFE_ZONE_ID,
        this.state.isRepaired(ShipSystemId.LIFE_SUPPORT)
      );
    }
    return this.state.getVisualState();
  }

  public reset(): void {
    this.state.reset();
    if (this.safeZones) {
      this.safeZones.setZoneActive(SPACECRAFT_SAFE_ZONE_ID, false);
    }
  }
}
