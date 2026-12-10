import { ShipRegistry } from './ShipRegistry';
import {
  ShipRepairStatus,
  ShipSystemId,
  ShipVisualState,
} from './ShipTypes';

/**
 * Authoritative runtime repair state for the damaged spacecraft.
 * Decoupled from Three.js rendering and React UI.
 */
export class ShipState {
  private readonly repaired = new Set<ShipSystemId>();
  private readonly registry: ShipRegistry;

  constructor(registry: ShipRegistry = new ShipRegistry()) {
    this.registry = registry;
  }

  public isRepaired(id: ShipSystemId): boolean {
    return this.repaired.has(id);
  }

  public markRepaired(id: ShipSystemId): boolean {
    if (this.repaired.has(id)) return false;
    this.repaired.add(id);
    return true;
  }

  public getStatus(id: ShipSystemId): ShipRepairStatus {
    if (this.repaired.has(id)) return 'repaired';
    const def = this.registry.getById(id);
    if (!def) return 'locked';
    if (def.prerequisite && !this.repaired.has(def.prerequisite)) {
      return 'locked';
    }
    return 'damaged';
  }

  public getRepairedCount(): number {
    return this.repaired.size;
  }

  public getTotalCount(): number {
    return this.registry.getAll().length;
  }

  public isFullyRepaired(): boolean {
    return this.getRepairedCount() >= this.getTotalCount();
  }

  public getVisualState(): ShipVisualState {
    const hullRepaired = this.repaired.has(ShipSystemId.HULL_INTEGRITY);
    const powerRestored = this.repaired.has(ShipSystemId.POWER_CORE);
    const lifeSupportActive = this.repaired.has(ShipSystemId.LIFE_SUPPORT);
    return {
      hullRepaired,
      airlockOpen: hullRepaired,
      powerRestored,
      lifeSupportActive,
      repairedCount: this.repaired.size,
      totalCount: this.getTotalCount(),
    };
  }

  public getRepairedSystems(): ShipSystemId[] {
    return Array.from(this.repaired);
  }

  public restoreRepairedSystems(systems: ReadonlyArray<ShipSystemId>): void {
    this.repaired.clear();
    for (let i = 0; i < systems.length; i++) {
      const id = systems[i];
      if (this.registry.getById(id)) {
        this.repaired.add(id);
      }
    }
  }

  public reset(): void {
    this.repaired.clear();
  }
}
