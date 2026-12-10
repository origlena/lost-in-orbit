import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { ItemId } from '../inventory/ItemTypes';

export const OUTPOST_SAFE_ZONE_ID = 'outpost_04_life_support';
export const OUTPOST_STATION_NAME = 'OUTPOST-04 // NOVA-7 RESEARCH';

/**
 * Deterministic world anchor for the abandoned research outpost plateau.
 * Located north-northeast of the Landing Pod (0.5, -7.5) and Damaged Spacecraft (10.5, -17.5)
 * with zero overlap with starter landmarks or base area.
 */
export const OUTPOST_ANCHOR_XZ = {
  x: 16,
  z: -82,
} as const;

export const OUTPOST_PLATEAU_HEIGHT = 7;

export type OutpostLogId =
  | 'log_ch2_expedition_record'
  | 'log_ch2_signal_anomaly'
  | 'log_ch2_final_entry';

export const OUTPOST_RESEARCH_LOG_IDS: readonly OutpostLogId[] = [
  'log_ch2_expedition_record',
  'log_ch2_signal_anomaly',
  'log_ch2_final_entry',
];

export type OutpostInteractableKind =
  | 'outpost_entrance_door'
  | 'outpost_power_panel'
  | 'outpost_aux_power_terminal'
  | 'outpost_lab_door'
  | 'outpost_comms_door'
  | 'outpost_sealed_panel'
  | 'outpost_research_terminal'
  | 'outpost_comms_console'
  | 'outpost_comms_array';

export type OutpostRoomZone =
  | 'exterior'
  | 'corridor'
  | 'power_room'
  | 'research_lab'
  | 'comms_room'
  | 'sector_b';

export interface OutpostMaterialCost {
  itemId: ItemId;
  quantity: number;
}

export const AUX_POWER_REPAIR_COSTS: readonly OutpostMaterialCost[] = [
  { itemId: ItemId.POWER_CELL, quantity: 1 },
  { itemId: ItemId.ELECTRONIC_COMPONENTS, quantity: 1 },
  { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
];

export const COMMS_ARRAY_REPAIR_COSTS: readonly OutpostMaterialCost[] = [
  { itemId: ItemId.COMMS_RELAY_MODULE, quantity: 1 },
  { itemId: ItemId.ALLOY_PLATE_BLOCK, quantity: 2 },
];

export interface OutpostResearchLogDefinition {
  id: OutpostLogId;
  code: string;
  title: string;
  timestamp: string;
  author: string;
  summary: string;
  body: string;
}

export const OUTPOST_RESEARCH_LOGS: readonly OutpostResearchLogDefinition[] = [
  {
    id: 'log_ch2_expedition_record',
    code: 'LOG 01',
    title: 'EXPEDITION RECORD',
    timestamp: 'CYCLE 014 · 08:42 UTC',
    author: 'DR. ELENA VANCE // LEAD XENOGEOLOGIST',
    summary:
      'Outpost-04 established in NOVA-7 northern shelf to survey anomalous sub-glacial resonances.',
    body:
      'Survey team Helios-Four completed modular deployment of Outpost-04 at northern basin coordinates. Core drilling confirmed thick cryogenic basalt layered over an unusually dense ice shelf. Initial atmospheric and orbital telemetry remained nominal, though Saturn’s magnetosphere periodically disrupts our high-gain uplink. Seven personnel on site; supply shuttle scheduled in ninety days.',
  },
  {
    id: 'log_ch2_signal_anomaly',
    code: 'LOG 02',
    title: 'SIGNAL ANOMALY',
    timestamp: 'CYCLE 051 · 22:19 UTC',
    author: 'MARCUS CHEN // COMMUNICATIONS ENGINEER',
    summary:
      'A repeating 142.8 MHz carrier is echoing from beneath the ice shelf—not from orbit.',
    body:
      'At first we assumed the 142.8 MHz narrowband pulse was bounced orbital traffic from a lost relay buoy. Triangulation proved us wrong. The carrier originates below the northern ice shelf—nearly two kilometres beneath the bedrock crust. Its harmonic modulation shifts whenever our surface array transmits. Dr. Vance ordered a deep acoustic scan before notifying Earth Command.',
  },
  {
    id: 'log_ch2_final_entry',
    code: 'LOG 03',
    title: 'FINAL ENTRY',
    timestamp: 'CYCLE 063 · 03:07 UTC',
    author: 'DR. ELENA VANCE // EMERGENCY ARCHIVE',
    summary:
      'Auxiliary power cut across the station. The evacuation order was aborted before completion.',
    body:
      'Primary reactor bus failed forty minutes after the sub-glacial cavity scan reached resonance depth. Something in the ice answered on our exact emergency frequency—repeating our own distress call back to us. We sealed Sector B and cut exterior array power to stop the relay from broadcasting into orbit. If anyone intercepts our beacon and comes looking for us: repair the array only to call home, and whatever you hear below the ice—',
  },
];

export interface OutpostInteractableTarget {
  kind: OutpostInteractableKind;
  title: string;
  actionLabel: string;
  hint: string;
  position: Vec3;
  maxDistance: number;
  locked?: boolean;
  completed?: boolean;
}

export interface SerializedOutpostState {
  discovered: boolean;
  enteredStation: boolean;
  entranceDoorOpen: boolean;
  labDoorOpen: boolean;
  commsDoorOpen: boolean;
  powerPanelInspected: boolean;
  auxiliaryPowerRestored: boolean;
  sealedPanelInspected: boolean;
  commsConsoleInspected: boolean;
  recoveredLogIds: OutpostLogId[];
  commsArrayInspected: boolean;
  commsArrayRepaired: boolean;
  commsArrayActivated: boolean;
  sectorBDataCoreInserted: boolean;
  sectorBDecrypted: boolean;
  sectorBUnlocked: boolean;
  sectorBDoorOpen: boolean;
}

export interface OutpostHudSnapshot extends SerializedOutpostState {
  anchor: Vec3;
  commsArrayPosition: Vec3;
  recoveredLogCount: number;
  totalLogCount: number;
  allLogsRecovered: boolean;
  currentRoom: OutpostRoomZone;
  distanceToOutpost: number;
  bearingDegrees: number;
}

export interface OutpostTransactionResult {
  ok: boolean;
  message: string;
  missingItems?: Array<{ itemId: ItemId; required: number; available: number }>;
  alreadyCompleted?: boolean;
}

export interface OutpostBuildingGeometrySpec {
  anchor: Vec3;
  wallColliders: StaticBoxCollider[];
  entranceDoorCollider: StaticBoxCollider;
  labDoorCollider: StaticBoxCollider;
  commsDoorCollider: StaticBoxCollider;
  sectorBDoorCollider: StaticBoxCollider;
  commsArrayCollider: StaticBoxCollider;
  protectionBounds: StaticBoxCollider;
}

export function createDefaultOutpostState(): SerializedOutpostState {
  return {
    discovered: false,
    enteredStation: false,
    entranceDoorOpen: false,
    labDoorOpen: false,
    commsDoorOpen: false,
    powerPanelInspected: false,
    auxiliaryPowerRestored: false,
    sealedPanelInspected: false,
    commsConsoleInspected: false,
    recoveredLogIds: [],
    commsArrayInspected: false,
    commsArrayRepaired: false,
    commsArrayActivated: false,
    sectorBDataCoreInserted: false,
    sectorBDecrypted: false,
    sectorBUnlocked: false,
    sectorBDoorOpen: false,
  };
}
