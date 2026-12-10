import { BaseRegistry } from './BaseRegistry';
import {
  BasePowerState,
  BaseStructureId,
  PlacedBaseStructure,
} from './BaseTypes';

/**
 * Lightweight decoupled power grid simulation.
 * Aggregates Solar Generator output and deterministically allocates power to base consumers
 * (Habitat Modules) without negative or fabricated power values.
 */
export class PowerGridSystem {
  private readonly registry: BaseRegistry;
  private lastState: BasePowerState = {
    totalGenerated: 0,
    totalConsumed: 0,
    totalDemand: 0,
    netPower: 0,
    generatorCount: 0,
    activeHabitatCount: 0,
    totalHabitatCount: 0,
  };

  constructor(registry: BaseRegistry = new BaseRegistry()) {
    this.registry = registry;
  }

  public getState(): BasePowerState {
    return { ...this.lastState };
  }

  /**
   * Recomputes grid generation, demand, and per-structure power states.
   * Returns true if any structure's `isPowered` flag or summary metrics changed.
   */
  public evaluate(structures: PlacedBaseStructure[]): boolean {
    let totalGenerated = 0;
    let totalDemand = 0;
    let generatorCount = 0;
    let totalHabitatCount = 0;
    let totalFuelStationCount = 0;
    const consumers: Array<{ structure: PlacedBaseStructure; cost: number }> = [];

    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      const def = this.registry.getById(s.type);
      if (!def) continue;

      if (def.powerProduced > 0) {
        generatorCount++;
        const produced = Math.max(0, def.powerProduced);
        totalGenerated += produced;
        s.isPowered = produced > 0;
      } else if (def.powerConsumed > 0) {
        const cost = Math.max(0, def.powerConsumed);
        totalDemand += cost;
        if (s.type === BaseStructureId.HABITAT_MODULE) {
          totalHabitatCount++;
        } else if (s.type === BaseStructureId.FUEL_CELL_STATION) {
          totalFuelStationCount++;
        }
        consumers.push({ structure: s, cost });
      } else {
        s.isPowered = true;
      }
    }

    let remaining = totalGenerated;
    let totalConsumed = 0;
    let activeHabitatCount = 0;
    let activeFuelStationCount = 0;
    let structurePowerChanged = false;

    for (let i = 0; i < consumers.length; i++) {
      const { structure, cost } = consumers[i];
      const nextPowered = remaining >= cost && cost > 0;
      if (nextPowered) {
        remaining -= cost;
        totalConsumed += cost;
        if (structure.type === BaseStructureId.HABITAT_MODULE) {
          activeHabitatCount++;
        } else if (structure.type === BaseStructureId.FUEL_CELL_STATION) {
          activeFuelStationCount++;
        }
      }
      if (structure.isPowered !== nextPowered) {
        structure.isPowered = nextPowered;
        structurePowerChanged = true;
      }
    }

    const nextState: BasePowerState = {
      totalGenerated,
      totalConsumed,
      totalDemand,
      netPower: Math.max(0, totalGenerated - totalConsumed),
      generatorCount,
      activeHabitatCount,
      totalHabitatCount,
      activeFuelStationCount,
      totalFuelStationCount,
    };

    const summaryChanged =
      this.lastState.totalGenerated !== nextState.totalGenerated ||
      this.lastState.totalConsumed !== nextState.totalConsumed ||
      this.lastState.totalDemand !== nextState.totalDemand ||
      this.lastState.netPower !== nextState.netPower ||
      this.lastState.generatorCount !== nextState.generatorCount ||
      this.lastState.activeHabitatCount !== nextState.activeHabitatCount ||
      this.lastState.totalHabitatCount !== nextState.totalHabitatCount ||
      (this.lastState.activeFuelStationCount ?? 0) !== activeFuelStationCount ||
      (this.lastState.totalFuelStationCount ?? 0) !== totalFuelStationCount;

    this.lastState = nextState;
    return structurePowerChanged || summaryChanged;
  }
}
