import { ItemId } from '../inventory/ItemTypes';

export const EARTH_RETURN_CORRIDOR_LABEL = 'Saturn Escape Corridor 04-A';
export const FUEL_CELLS_REQUIRED = 2;

export interface LaunchIngredientRequirement {
  itemId: ItemId;
  quantity: number;
}

export const PROPULSION_REPAIR_COSTS: readonly LaunchIngredientRequirement[] = [
  { itemId: ItemId.PROPULSION_COMPONENT, quantity: 1 },
  { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 3 },
  { itemId: ItemId.POWER_CELL, quantity: 1 },
];

export const LAUNCH_CONTROL_COSTS: readonly LaunchIngredientRequirement[] = [
  { itemId: ItemId.LAUNCH_CONTROL_MODULE, quantity: 1 },
];

export interface SerializedLaunchPrepState {
  flightDiagnosticsRun: boolean;
  navCoreVerified: boolean;
  navArchiveDecoded: boolean;
  earthReturnTrajectoryCalculated: boolean;
  trajectoryCorridorLabel: string;
  propulsionInspected: boolean;
  propulsionRepaired: boolean;
  propulsionTested: boolean;
  fuelCellsLoaded: number;
  auxPowerLinked: boolean;
  fuelReservesReady: boolean;
  commsArrayUpgradedForOrbit: boolean;
  orbitalTrajectoryTransmitted: boolean;
  finalSignalReceived: boolean;
  launchWindowConfirmed: boolean;
  launchControlInstalled: boolean;
  preLaunchChecklistVerified: boolean;
  finaleSequenceCompleted: boolean;
}

export function createDefaultLaunchPrepState(): SerializedLaunchPrepState {
  return {
    flightDiagnosticsRun: false,
    navCoreVerified: false,
    navArchiveDecoded: false,
    earthReturnTrajectoryCalculated: false,
    trajectoryCorridorLabel: 'Uncomputed',
    propulsionInspected: false,
    propulsionRepaired: false,
    propulsionTested: false,
    fuelCellsLoaded: 0,
    auxPowerLinked: false,
    fuelReservesReady: false,
    commsArrayUpgradedForOrbit: false,
    orbitalTrajectoryTransmitted: false,
    finalSignalReceived: false,
    launchWindowConfirmed: false,
    launchControlInstalled: false,
    preLaunchChecklistVerified: false,
    finaleSequenceCompleted: false,
  };
}

export type LaunchReadinessChecklistId =
  | 'hull_integrity'
  | 'power_core'
  | 'life_support'
  | 'navigation_core'
  | 'propulsion'
  | 'fuel_and_power'
  | 'outpost_comms'
  | 'launch_control';

export interface LaunchReadinessChecklistItem {
  id: LaunchReadinessChecklistId;
  label: string;
  completed: boolean;
  detail: string;
}

export interface LaunchPrepVisualState {
  navTrajectoryDecoded: boolean;
  propulsionRepaired: boolean;
  propulsionTested: boolean;
  fuelCellsLoaded: number;
  fuelReservesReady: boolean;
  orbitalCommsSynced: boolean;
  launchControlInstalled: boolean;
  finaleSequenceCompleted: boolean;
}

export interface LaunchPrepHudSnapshot extends SerializedLaunchPrepState {
  hasLostNavCoreInInventory: boolean;
  baseFuelStationTotal: number;
  baseFuelStationActive: number;
  baseGridNetPower: number;
  baseGridGenerated: number;
  baseFuelPowerReady: boolean;
  fuelCellsRequired: number;
  checklist: LaunchReadinessChecklistItem[];
  completedChecklistCount: number;
  totalChecklistCount: number;
  readinessPercent: number;
  allSystemsReadyForFinale: boolean;
  diagnosticsSummary: string;
}

export interface LaunchPrepActionResult {
  ok: boolean;
  message: string;
  alreadyDone?: boolean;
}
