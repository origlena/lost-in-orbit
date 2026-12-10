import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { ItemId } from '../inventory/ItemTypes';

export const SUBGLACIAL_COMPLEX_SAFE_ZONE_ID = 'subglacial_research_complex_life_support';
export const SUBGLACIAL_SURFACE_Y = 7.0;
export const SUBGLACIAL_FLOOR_Y = -18.0;

export const SHAFT_BOUNDS = {
  minX: 8.0,
  maxX: 11.0,
  minZ: -88.0,
  maxZ: -85.0,
  centerX: 9.5,
  centerZ: -86.5,
} as const;

export type SubglacialRoomZone =
  | 'surface'
  | 'elevator_shaft'
  | 'drill_gallery'
  | 'central_corridor'
  | 'power_control'
  | 'cryo_storage'
  | 'geo_lab'
  | 'observation_chamber'
  | 'deep_monitoring'
  | 'navigation_archive';

export type UndergroundLogId =
  | 'log_ch3_discovery'
  | 'log_ch3_experiment'
  | 'log_ch3_evacuation';

export const UNDERGROUND_LOG_IDS: readonly UndergroundLogId[] = [
  'log_ch3_discovery',
  'log_ch3_experiment',
  'log_ch3_evacuation',
];

export interface UndergroundLogDefinition {
  id: UndergroundLogId;
  code: string;
  title: string;
  roomName: string;
  timestamp: string;
  author: string;
  summary: string;
  body: string;
}

export const UNDERGROUND_LAB_LOGS: readonly UndergroundLogDefinition[] = [
  {
    id: 'log_ch3_discovery',
    code: 'SUB-LOG 01',
    title: 'THE DISCOVERY',
    roomName: 'Cryogenic Storage Room',
    timestamp: 'CYCLE 054 · 11:18 UTC',
    author: 'DR. ELENA VANCE // CRYOGENICS BAY',
    summary:
      'Acoustic drilling breached an ancient pressurized ice vault 25 metres beneath Outpost-04.',
    body:
      'Drill head Three broke through dense cryogenic basalt into a naturally vaulted sub-glacial chamber at minus eighteen metres. The ice walls here are neither fractured by impacts nor formed by freezing meltwater—they are lattice-structured and faintly piezoluminescent. Ice core samples emit an electrostatic charge whenever exposed to 142.8 MHz RF sweeps.',
  },
  {
    id: 'log_ch3_experiment',
    code: 'SUB-LOG 02',
    title: 'THE EXPERIMENT',
    roomName: 'Geological Analysis Laboratory',
    timestamp: 'CYCLE 059 · 19:45 UTC',
    author: 'MARCUS CHEN // GEOLOGICAL LAB',
    summary:
      'Helios-Four connected orbital astrogation optics to the sub-glacial signal receiver.',
    body:
      'Instead of merely listening to the 142.8 MHz carrier, Command instructed us to bridge an orbital astrogation module into the deep harmonic receiver. When we locked phase across the ice lattice, telemetry briefly displayed orbital vector trajectories matching an approaching transport ship—years before any rescue ship was scheduled. Then every cryo-clamp on the lower floor ruptured.',
  },
  {
    id: 'log_ch3_evacuation',
    code: 'SUB-LOG 03',
    title: 'THE EVACUATION',
    roomName: 'Restricted Observation Chamber',
    timestamp: 'CYCLE 063 · 02:51 UTC',
    author: 'DR. ELENA VANCE // RESTRICTED LOCKDOWN',
    summary:
      'Emergency evacuation triggered after deep ice pulses disrupted power and repeated human distress voices.',
    body:
      'We cut the main lab bus, locked the orbital Navigation Component inside this chamber, and sealed the lower archive vault behind Sector-C bulkheads. Something inside the deep ice isn’t just reflecting radio waves—it is predicting trajectories and echoing voices back through our hardware. Seal Sector B on the way up. Leave the Navigation Core buried.',
  },
];

export type UndergroundInteractableKind =
  | 'underground_elevator_top'
  | 'underground_elevator_platform'
  | 'underground_elevator_bottom'
  | 'underground_complex_access'
  | 'underground_lab_power'
  | 'underground_log_1'
  | 'underground_log_2'
  | 'underground_log_3'
  | 'underground_crystal_node_1'
  | 'underground_crystal_node_2'
  | 'underground_nav_locker'
  | 'underground_signal_receiver'
  | 'underground_frequency_console'
  | 'underground_archive_power'
  | 'underground_nav_archive'
  | 'ori_surface_debrief';

export interface UndergroundInteractableTarget {
  kind: UndergroundInteractableKind;
  title: string;
  actionLabel: string;
  hint: string;
  position: Vec3;
  maxDistance: number;
  locked?: boolean;
  completed?: boolean;
}

export interface UnstableIceHazardZone {
  id: string;
  label: string;
  bounds: StaticBoxCollider;
}

export interface SerializedUndergroundState {
  elevatorPosition: 'top' | 'bottom';
  elevatorY: number;
  elevatorMoving: boolean;
  elevatorTarget: 'top' | 'bottom';
  drillGalleryEntered: boolean;
  complexAccessActivated: boolean;
  labPowerRestored: boolean;
  archivedLogIds: UndergroundLogId[];
  harvestedCrystalNodeIds: string[];
  navComponentRecovered: boolean;
  deepChamberEntered: boolean;
  signalReceiverInspected: boolean;
  signalReceiverRepaired: boolean;
  frequencyAnalyzed: boolean;
  deepSignalDataRecovered: boolean;
  archivePowerRestored: boolean;
  navComponentInserted: boolean;
  lostNavCoreRecovered: boolean;
  returnedToSurfaceWithCore: boolean;
  surfaceDebriefCompleted: boolean;
}

export interface UndergroundHudSnapshot extends SerializedUndergroundState {
  currentRoom: SubglacialRoomZone;
  inUnderground: boolean;
  inUnstableIceHazard: boolean;
  hazardWarningActive: boolean;
  hazardGraceRemaining: number;
  archivedLogCount: number;
  totalLogCount: number;
  elevatorAtTop: boolean;
  elevatorAtBottom: boolean;
}

export interface UndergroundTransactionResult {
  ok: boolean;
  message: string;
  alreadyCompleted?: boolean;
  missingItems?: Array<{ itemId: ItemId; required: number; available: number }>;
  grantedItem?: { itemId: ItemId; quantity: number };
}

export function createDefaultUndergroundState(): SerializedUndergroundState {
  return {
    elevatorPosition: 'top',
    elevatorY: SUBGLACIAL_SURFACE_Y,
    elevatorMoving: false,
    elevatorTarget: 'top',
    drillGalleryEntered: false,
    complexAccessActivated: false,
    labPowerRestored: false,
    archivedLogIds: [],
    harvestedCrystalNodeIds: [],
    navComponentRecovered: false,
    deepChamberEntered: false,
    signalReceiverInspected: false,
    signalReceiverRepaired: false,
    frequencyAnalyzed: false,
    deepSignalDataRecovered: false,
    archivePowerRestored: false,
    navComponentInserted: false,
    lostNavCoreRecovered: false,
    returnedToSurfaceWithCore: false,
    surfaceDebriefCompleted: false,
  };
}
