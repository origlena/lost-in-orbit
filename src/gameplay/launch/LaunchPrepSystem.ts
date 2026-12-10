import { BaseStructureManager } from '../base/BaseStructureManager';
import { BasePowerState } from '../base/BaseTypes';
import { InventorySystem } from '../inventory/InventorySystem';
import { getItemDefinition } from '../inventory/ItemRegistry';
import { ItemId } from '../inventory/ItemTypes';
import { OutpostSystem } from '../outpost/OutpostSystem';
import { ShipRepairSystem } from '../ship/ShipRepairSystem';
import { ShipSystemId } from '../ship/ShipTypes';
import {
  createDefaultLaunchPrepState,
  EARTH_RETURN_CORRIDOR_LABEL,
  FUEL_CELLS_REQUIRED,
  LAUNCH_CONTROL_COSTS,
  LaunchIngredientRequirement,
  LaunchPrepActionResult,
  LaunchPrepHudSnapshot,
  LaunchPrepVisualState,
  LaunchReadinessChecklistItem,
  PROPULSION_REPAIR_COSTS,
  SerializedLaunchPrepState,
} from './LaunchPrepTypes';

export interface LaunchPrepHooks {
  onStateChanged?: () => void;
  onFlightDiagnosticsRun?: (allCoreRepaired: boolean) => void;
  onNavArchiveDecoded?: () => void;
  onPropulsionRepaired?: () => void;
  onPropulsionTested?: () => void;
  onBaseFuelPowerVerified?: () => void;
  onFuelLoaded?: (loadedCount: number, requiredCount: number) => void;
  onOrbitalCommsSynced?: () => void;
  onLaunchControlInstalled?: () => void;
  onChecklistVerified?: () => void;
  onFinaleCompleted?: () => void;
}

/**
 * Pure simulation state machine managing Chapter 4 ("THE LAST HOPE"):
 * - Spacecraft flight diagnostics & Navigation Core trajectory decoding (without consuming core)
 * - Propulsion overhaul & safe static firing verification
 * - Base Fuel Cell Station grid verification + atomic propellant loading (2× FUEL_CELL)
 * - Outpost-04 Orbital Comms sync & Launch Window confirmation
 * - Launch Control Module installation & live-computed 8-point Pre-Launch Readiness Finale
 */
export class LaunchPrepSystem {
  private state: SerializedLaunchPrepState = createDefaultLaunchPrepState();
  private readonly shipRepair: ShipRepairSystem;
  private readonly base: BaseStructureManager;
  private readonly outpost: OutpostSystem;
  private readonly hooks: LaunchPrepHooks;

  constructor(
    shipRepair: ShipRepairSystem,
    base: BaseStructureManager,
    outpost: OutpostSystem,
    hooks: LaunchPrepHooks = {}
  ) {
    this.shipRepair = shipRepair;
    this.base = base;
    this.outpost = outpost;
    this.hooks = hooks;
  }

  public reset(): void {
    this.state = createDefaultLaunchPrepState();
    this.hooks.onStateChanged?.();
  }

  public getState(): SerializedLaunchPrepState {
    return { ...this.state };
  }

  public exportState(): SerializedLaunchPrepState {
    return { ...this.state };
  }

  public restoreState(snapshot: SerializedLaunchPrepState): void {
    const def = createDefaultLaunchPrepState();
    const clampedFuel = Math.max(
      0,
      Math.min(FUEL_CELLS_REQUIRED, Math.floor(snapshot.fuelCellsLoaded ?? 0))
    );
    this.state = {
      ...def,
      ...snapshot,
      fuelCellsLoaded: clampedFuel,
      fuelReservesReady:
        Boolean(snapshot.fuelReservesReady) && clampedFuel >= FUEL_CELLS_REQUIRED,
      trajectoryCorridorLabel: snapshot.earthReturnTrajectoryCalculated
        ? snapshot.trajectoryCorridorLabel || EARTH_RETURN_CORRIDOR_LABEL
        : 'Uncomputed',
    };
    this.hooks.onStateChanged?.();
  }

  public getVisualState(): LaunchPrepVisualState {
    return {
      navTrajectoryDecoded:
        this.state.navArchiveDecoded && this.state.earthReturnTrajectoryCalculated,
      propulsionRepaired: this.state.propulsionRepaired,
      propulsionTested: this.state.propulsionTested,
      fuelCellsLoaded: this.state.fuelCellsLoaded,
      fuelReservesReady: this.state.fuelReservesReady,
      orbitalCommsSynced:
        this.state.orbitalTrajectoryTransmitted &&
        this.state.launchWindowConfirmed,
      launchControlInstalled: this.state.launchControlInstalled,
      finaleSequenceCompleted: this.state.finaleSequenceCompleted,
    };
  }

  private getMissingPhase3Systems(): string[] {
    const missing: string[] = [];
    if (!this.shipRepair.state.isRepaired(ShipSystemId.HULL_INTEGRITY)) {
      missing.push('Hull Integrity');
    }
    if (!this.shipRepair.state.isRepaired(ShipSystemId.POWER_CORE)) {
      missing.push('Power Core');
    }
    if (!this.shipRepair.state.isRepaired(ShipSystemId.LIFE_SUPPORT)) {
      missing.push('Life Support');
    }
    return missing;
  }

  private isBaseFuelGridReady(power: BasePowerState): boolean {
    return (
      (power.activeFuelStationCount ?? 0) >= 1 &&
      power.totalGenerated > 0 &&
      power.netPower >= 0
    );
  }

  private consumeIngredientsAtomic(
    inventory: InventorySystem,
    costs: readonly LaunchIngredientRequirement[]
  ): { ok: true } | { ok: false; message: string } {
    for (const req of costs) {
      const avail = inventory.getItemCount(req.itemId);
      if (avail < req.quantity) {
        const def = getItemDefinition(req.itemId);
        return {
          ok: false,
          message: `Need ${req.quantity}× ${def.name} (have ${avail})`,
        };
      }
    }

    const rollbackSnapshot = inventory.serialize();
    for (const req of costs) {
      const removed = inventory.removeItem(req.itemId, req.quantity);
      if (!removed.ok) {
        inventory.deserialize(rollbackSnapshot);
        return {
          ok: false,
          message: 'Inventory transaction failed — restored safely',
        };
      }
    }
    return { ok: true };
  }

  /**
   * Synchronizes passive base fuel-grid status whenever BaseStructureManager changes.
   * Returns true if auxPowerLinked transitioned from false to true.
   */
  public syncBasePowerStatus(): boolean {
    const gridReady = this.isBaseFuelGridReady(this.base.getPowerState());
    if (gridReady && !this.state.auxPowerLinked) {
      this.state.auxPowerLinked = true;
      this.hooks.onBaseFuelPowerVerified?.();
      this.hooks.onStateChanged?.();
      return true;
    }
    return false;
  }

  public runFlightDiagnostics(
    inShipRange: boolean,
    inventory: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Move closer to the spacecraft to run Flight Diagnostics',
      };
    }

    const missing = this.getMissingPhase3Systems();
    const hasCore = inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1;
    this.state.flightDiagnosticsRun = true;
    if (hasCore) {
      this.state.navCoreVerified = true;
    }

    this.hooks.onFlightDiagnosticsRun?.(missing.length === 0);
    this.hooks.onStateChanged?.();

    if (missing.length > 0) {
      return {
        ok: true,
        message: `Flight Diagnostics logged: Repair ${missing.join(', ')} on Core Systems`,
      };
    }
    return {
      ok: true,
      message: hasCore
        ? 'Flight Diagnostics nominal — Navigation Core detected for archive decode'
        : 'Core systems nominal — retrieve Lost Navigation Core to decode return route',
    };
  }

  public decodeNavigationArchive(
    inShipRange: boolean,
    inventory: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach the spacecraft console to decode the Navigation Core',
      };
    }
    if (
      this.state.navArchiveDecoded &&
      this.state.earthReturnTrajectoryCalculated
    ) {
      return {
        ok: true,
        alreadyDone: true,
        message: `Trajectory already locked: ${this.state.trajectoryCorridorLabel}`,
      };
    }

    const hasNavCore =
      inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1;
    if (!hasNavCore) {
      return {
        ok: false,
        message:
          'Lost Navigation Core required in cargo (never consumed when decoded)',
      };
    }

    // Never consume LOST_NAVIGATION_CORE; preserve it intact in player inventory
    this.state.flightDiagnosticsRun = true;
    this.state.navCoreVerified = true;
    this.state.navArchiveDecoded = true;
    this.state.earthReturnTrajectoryCalculated = true;
    this.state.trajectoryCorridorLabel = EARTH_RETURN_CORRIDOR_LABEL;

    this.hooks.onNavArchiveDecoded?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message: `Archive decoded — Return trajectory locked: ${EARTH_RETURN_CORRIDOR_LABEL}`,
    };
  }

  public inspectPropulsion(inShipRange: boolean): LaunchPrepActionResult {
    if (!inShipRange) {
      return { ok: false, message: 'Move closer to the spacecraft aft bay' };
    }
    if (!this.state.propulsionInspected) {
      this.state.propulsionInspected = true;
      this.hooks.onStateChanged?.();
    }
    return {
      ok: true,
      message: this.state.propulsionRepaired
        ? 'Propulsion assemblies restored'
        : 'Thruster injectors fractured — requires Propulsion Component, 3× Alloy, Power Cell',
    };
  }

  public repairPropulsion(
    inShipRange: boolean,
    inventory: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach the spacecraft to overhaul Propulsion System',
      };
    }
    if (this.state.propulsionRepaired) {
      return {
        ok: true,
        alreadyDone: true,
        message: 'Propulsion System already overhauled',
      };
    }

    const tx = this.consumeIngredientsAtomic(inventory, PROPULSION_REPAIR_COSTS);
    if (!tx.ok) {
      return { ok: false, message: tx.message };
    }

    this.state.propulsionInspected = true;
    this.state.propulsionRepaired = true;
    this.hooks.onPropulsionRepaired?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message:
        'Propulsion System overhauled — run Safe Engine Firing Test to verify thrust',
    };
  }

  public testPropulsion(inShipRange: boolean): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach the spacecraft to initiate Safe Engine Firing Test',
      };
    }
    if (!this.state.propulsionRepaired) {
      return {
        ok: false,
        message: 'Overhaul the Propulsion System before running a thrust test',
      };
    }
    if (this.state.propulsionTested) {
      return {
        ok: true,
        alreadyDone: true,
        message: 'Propulsion firing telemetry already verified nominal',
      };
    }

    if (!this.shipRepair.state.isRepaired(ShipSystemId.POWER_CORE)) {
      return {
        ok: false,
        message: 'Repair Spacecraft Power Core before testing thrusters',
      };
    }
    if (!this.shipRepair.state.isRepaired(ShipSystemId.HULL_INTEGRITY)) {
      return {
        ok: false,
        message: 'Repair Spacecraft Hull Integrity before static burn test',
      };
    }

    this.state.propulsionTested = true;
    this.hooks.onPropulsionTested?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message: 'Low-thrust static burn nominal — zero chamber anomalies',
    };
  }

  public verifyBaseFuelPower(): LaunchPrepActionResult {
    const power = this.base.getPowerState();
    const ready = this.isBaseFuelGridReady(power);
    if (!ready) {
      return {
        ok: false,
        message:
          (power.totalFuelStationCount ?? 0) === 0
            ? 'Construct a Fuel Cell Station in Build Mode [B] (-4W load)'
            : 'Fuel Cell Station unpowered — add Solar Generator (+10W) so net power ≥ 0W',
      };
    }
    const newlyLinked = !this.state.auxPowerLinked;
    this.state.auxPowerLinked = true;
    if (newlyLinked) {
      this.hooks.onBaseFuelPowerVerified?.();
    }
    this.hooks.onStateChanged?.();
    return {
      ok: true,
      alreadyDone: !newlyLinked,
      message: 'Fuel Cell Station active and balanced on Base Power Grid',
    };
  }

  public loadFuelCell(
    inShipRange: boolean,
    inventory: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach the spacecraft to load Cryogenic Fuel Cells',
      };
    }
    if (this.state.fuelCellsLoaded >= FUEL_CELLS_REQUIRED) {
      return {
        ok: true,
        alreadyDone: true,
        message: `Propellant manifold full (${FUEL_CELLS_REQUIRED}/${FUEL_CELLS_REQUIRED})`,
      };
    }

    const power = this.base.getPowerState();
    if (!this.isBaseFuelGridReady(power)) {
      return {
        ok: false,
        message:
          (power.totalFuelStationCount ?? 0) === 0
            ? 'Build & power a Fuel Cell Station [B] before transferring fuel cells'
            : 'Power your Fuel Cell Station (Solar Generator net ≥ 0W) before transfer',
      };
    }

    const tx = this.consumeIngredientsAtomic(inventory, [
      { itemId: ItemId.FUEL_CELL, quantity: 1 },
    ]);
    if (!tx.ok) {
      return { ok: false, message: tx.message };
    }

    this.state.auxPowerLinked = true;
    this.state.fuelCellsLoaded = Math.min(
      FUEL_CELLS_REQUIRED,
      this.state.fuelCellsLoaded + 1
    );
    this.state.fuelReservesReady =
      this.state.fuelCellsLoaded >= FUEL_CELLS_REQUIRED;

    this.hooks.onFuelLoaded?.(this.state.fuelCellsLoaded, FUEL_CELLS_REQUIRED);
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message: this.state.fuelReservesReady
        ? `Propellant manifold pressurized (${this.state.fuelCellsLoaded}/${FUEL_CELLS_REQUIRED} Fuel Cells)`
        : `Loaded Fuel Cell ${this.state.fuelCellsLoaded}/${FUEL_CELLS_REQUIRED}`,
    };
  }

  public syncOutpostOrbitalComms(): LaunchPrepActionResult {
    if (
      this.state.orbitalTrajectoryTransmitted &&
      this.state.launchWindowConfirmed
    ) {
      return {
        ok: true,
        alreadyDone: true,
        message:
          'Orbital trajectory already transmitted — launch window confirmed',
      };
    }

    const outpostState = this.outpost.getState();
    if (!outpostState.auxiliaryPowerRestored) {
      return {
        ok: false,
        message: 'Outpost-04 Auxiliary Power is offline',
      };
    }
    if (!outpostState.commsArrayRepaired) {
      return {
        ok: false,
        message: 'Repair Outpost-04 Communication Array before orbital sync',
      };
    }
    if (!this.state.earthReturnTrajectoryCalculated) {
      return {
        ok: false,
        message:
          'Decode Lost Navigation Core at spacecraft before broadcasting Earth trajectory',
      };
    }

    this.state.commsArrayUpgradedForOrbit = true;
    this.state.orbitalTrajectoryTransmitted = true;
    this.state.finalSignalReceived = true;
    this.state.launchWindowConfirmed = true;

    this.hooks.onOrbitalCommsSynced?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message:
        'Orbital trajectory uplink confirmed — 142.8 MHz automated return echo logged',
    };
  }

  public installLaunchControlModule(
    inShipRange: boolean,
    inventory: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach the spacecraft cockpit to install Launch Control',
      };
    }
    if (this.state.launchControlInstalled) {
      return {
        ok: true,
        alreadyDone: true,
        message: 'Launch Control Module already installed in cockpit avionics',
      };
    }

    const tx = this.consumeIngredientsAtomic(inventory, LAUNCH_CONTROL_COSTS);
    if (!tx.ok) {
      return { ok: false, message: tx.message };
    }

    this.state.launchControlInstalled = true;
    this.hooks.onLaunchControlInstalled?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message:
        'Launch Control Module installed — verify 8-point Launch Readiness Checklist',
    };
  }

  public buildChecklist(
    inventory?: InventorySystem
  ): LaunchReadinessChecklistItem[] {
    const power = this.base.getPowerState();
    const hullOk = this.shipRepair.state.isRepaired(ShipSystemId.HULL_INTEGRITY);
    const powerOk = this.shipRepair.state.isRepaired(ShipSystemId.POWER_CORE);
    const lifeOk = this.shipRepair.state.isRepaired(ShipSystemId.LIFE_SUPPORT);

    const navOk =
      this.state.navArchiveDecoded && this.state.earthReturnTrajectoryCalculated;
    const hasCoreInCargo = inventory
      ? inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1
      : this.state.navCoreVerified;

    const propOk =
      this.state.propulsionRepaired && this.state.propulsionTested;

    const baseGridOk = this.isBaseFuelGridReady(power);
    const fuelCountOk = this.state.fuelCellsLoaded >= FUEL_CELLS_REQUIRED;
    const fuelPowerOk = baseGridOk && fuelCountOk && this.state.fuelReservesReady;

    const commsOk =
      this.state.commsArrayUpgradedForOrbit &&
      this.state.orbitalTrajectoryTransmitted &&
      this.state.launchWindowConfirmed;

    const launchControlOk = this.state.launchControlInstalled;

    return [
      {
        id: 'hull_integrity',
        label: 'Hull Integrity Sealed',
        completed: hullOk,
        detail: hullOk
          ? 'Reinforced fuselage airtight'
          : 'Repair Hull Integrity on Core Systems tab',
      },
      {
        id: 'power_core',
        label: 'Spacecraft Power Core Online',
        completed: powerOk,
        detail: powerOk
          ? 'Primary reactor delivering flight bus power'
          : 'Repair Power Core on Core Systems tab',
      },
      {
        id: 'life_support',
        label: 'Cabin Life Support Operational',
        completed: lifeOk,
        detail: lifeOk
          ? 'O₂ scrubbers & cabin thermal loop nominal'
          : 'Repair Life Support on Core Systems tab',
      },
      {
        id: 'navigation_core',
        label: 'Navigation Core Decoded',
        completed: navOk,
        detail: navOk
          ? `Course locked: ${this.state.trajectoryCorridorLabel}`
          : hasCoreInCargo
            ? 'Open Navigation Core tab to decode Earth trajectory'
            : 'Carry Lost Navigation Core to decode return route',
      },
      {
        id: 'propulsion',
        label: 'Propulsion Overhauled & Firing Tested',
        completed: propOk,
        detail: propOk
          ? 'Dual thrusters passed low-thrust burn test'
          : this.state.propulsionRepaired
            ? 'Run Safe Engine Firing Test on Propulsion Bay tab'
            : 'Overhaul Propulsion Bay (1 Propulsion, 3 Alloy, 1 Power Cell)',
      },
      {
        id: 'fuel_and_power',
        label: 'Fuel Station Powered & Propellant Loaded',
        completed: fuelPowerOk,
        detail: fuelPowerOk
          ? `${FUEL_CELLS_REQUIRED}/${FUEL_CELLS_REQUIRED} Fuel Cells pressurized on active grid`
          : !baseGridOk
            ? 'Power a Fuel Cell Station in Base Grid (net ≥ 0W)'
            : `Load ${FUEL_CELLS_REQUIRED - this.state.fuelCellsLoaded} more Fuel Cell(s) (${this.state.fuelCellsLoaded}/${FUEL_CELLS_REQUIRED})`,
      },
      {
        id: 'outpost_comms',
        label: 'Outpost-04 Orbital Comms Synchronized',
        completed: commsOk,
        detail: commsOk
          ? 'Launch window confirmed (142.8 MHz relay logged)'
          : 'Visit Outpost-04 Communication Array [F] to broadcast orbital trajectory',
      },
      {
        id: 'launch_control',
        label: 'Launch Control Module Installed',
        completed: launchControlOk,
        detail: launchControlOk
          ? this.state.preLaunchChecklistVerified
            ? 'Flight ignition interlocks armed & verified'
            : 'Module seated — verify final pre-launch readiness'
          : 'Craft & install 1× Launch Control Module',
      },
    ];
  }

  public verifyPreLaunchChecklist(
    inShipRange: boolean,
    inventory?: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach spacecraft cockpit to verify Launch Checklist',
      };
    }

    const checklist = this.buildChecklist(inventory);
    const incomplete = checklist.filter((item) => !item.completed);
    if (incomplete.length > 0) {
      return {
        ok: false,
        message: `Checklist incomplete (${checklist.length - incomplete.length}/${checklist.length}): ${incomplete[0].label}`,
      };
    }

    this.state.preLaunchChecklistVerified = true;
    this.hooks.onChecklistVerified?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message: 'All 8 Launch Readiness systems verified 100% nominal',
    };
  }

  public executePreLaunchFinale(
    inShipRange: boolean,
    inventory?: InventorySystem
  ): LaunchPrepActionResult {
    if (!inShipRange) {
      return {
        ok: false,
        message: 'Approach the spacecraft to engage Pre-Launch Ignition Hold',
      };
    }
    if (this.state.finaleSequenceCompleted) {
      return {
        ok: true,
        alreadyDone: true,
        message:
          'Spacecraft cleared for departure — Chapter 5 awaits ignition command',
      };
    }

    const checklist = this.buildChecklist(inventory);
    const incomplete = checklist.filter((item) => !item.completed);
    if (incomplete.length > 0) {
      return {
        ok: false,
        message: `Cannot engage Pre-Launch Sequence: ${incomplete[0].label} incomplete`,
      };
    }

    this.state.preLaunchChecklistVerified = true;
    this.state.finaleSequenceCompleted = true;
    this.hooks.onChecklistVerified?.();
    this.hooks.onFinaleCompleted?.();
    this.hooks.onStateChanged?.();

    return {
      ok: true,
      message:
        'PRE-LAUNCH SEQUENCE ARMED — Spacecraft ready for Earth departure (Chapter 4 Complete)',
    };
  }

  public getHudSnapshot(inventory?: InventorySystem): LaunchPrepHudSnapshot {
    const power = this.base.getPowerState();
    const checklist = this.buildChecklist(inventory);
    const completedCount = checklist.filter((c) => c.completed).length;
    const totalCount = checklist.length;
    const readinessPercent = Math.round((completedCount / totalCount) * 100);
    const baseFuelPowerReady = this.isBaseFuelGridReady(power);
    const missing = this.getMissingPhase3Systems();

    const diagnosticsSummary =
      missing.length > 0
        ? `Pending Core Repairs: ${missing.join(', ')}`
        : this.state.navArchiveDecoded
          ? `Course Locked · ${this.state.trajectoryCorridorLabel}`
          : 'Core Bus Nominal · Ready for Navigation Decode';

    return {
      ...this.state,
      hasLostNavCoreInInventory: inventory
        ? inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1
        : false,
      baseFuelStationTotal: power.totalFuelStationCount ?? 0,
      baseFuelStationActive: power.activeFuelStationCount ?? 0,
      baseGridNetPower: power.netPower,
      baseGridGenerated: power.totalGenerated,
      baseFuelPowerReady,
      fuelCellsRequired: FUEL_CELLS_REQUIRED,
      checklist,
      completedChecklistCount: completedCount,
      totalChecklistCount: totalCount,
      readinessPercent,
      allSystemsReadyForFinale: completedCount === totalCount,
      diagnosticsSummary,
    };
  }
}
