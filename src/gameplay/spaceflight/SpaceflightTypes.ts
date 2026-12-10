export type SpaceflightStationId =
  | 'cockpit_helm'
  | 'navigation_console'
  | 'engineering_station'
  | 'comms_console'
  | 'life_support_panel'
  | 'observation_window';

export type SpaceflightPhase =
  | 'surface_docked'
  | 'launch_cinematic'
  | 'deep_space_transit'
  | 'signal_analysis'
  | 'course_correction'
  | 'earth_approach'
  | 'earth_return_cinematic'
  | 'campaign_completed';

export interface SpaceflightStationDefinition {
  id: SpaceflightStationId;
  name: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  deckLocation: string;
  actionLabel: string;
  promptAction: string;
  position: { x: number; y: number; z: number };
  interactionRadius: number;
}

export interface SerializedSpaceflightState {
  /** Whether the spacecraft has lifted off from NOVA-7 and is inside the spaceflight phase */
  inSpaceflight: boolean;
  /** High-level phase of Chapter 5 spaceflight progression */
  phase: SpaceflightPhase;
  /** Mission 5.1: Departure trajectory confirmed at cockpit helm / console */
  departureConfirmed: boolean;
  /** Mission 5.1: Launch liftoff and orbital ascent sequence completed */
  launchSequenceCompleted: boolean;
  /** Mission 5.2: Shipboard systems diagnostic check performed at cockpit helm */
  shipStatusInspected: boolean;
  /** Mission 5.2: Life-support oxygen/scrubber telemetry verified */
  lifeSupportMonitored: boolean;
  /** Mission 5.2: Deep-space transit trajectory checked at navigation console */
  navSystemsChecked: boolean;
  /** Mission 5.2: Sub-step 1 of engineering maintenance (coolant loop pressure equalized) */
  coolantRoutingBalanced: boolean;
  /** Mission 5.2: Sub-step 2 of engineering maintenance (aft thruster trim calibrated) */
  thrusterTrimCalibrated: boolean;
  /** Mission 5.2: Hands-on engineering maintenance task completed */
  engineeringMaintenanceDone: boolean;
  /** Mission 5.2: Exterior Saturn rings & Earth horizon observed from viewport */
  observationWindowVisited: boolean;
  /** Mission 5.3: 142.8 MHz anomalous carrier detected inside navigation archive */
  anomalousSignalDetected: boolean;
  /** Mission 5.3: Communications console inspected during deep-space transit */
  commsConsoleInspected: boolean;
  /** Mission 5.3: Carrier pattern compared against recovered Ch 2-4 Helios-Four archives */
  archivedLogsCompared: boolean;
  /** Mission 5.3: 142.8 MHz harmonic isolated and decoded, resolving the NOVA-7 mystery */
  signalSourceIsolated: boolean;
  /** Mission 5.4: Trajectory drift / vector conflict triggered by harmonic interference */
  navigationConflictActive: boolean;
  /** Mission 5.4: Conflict between archived Helios-Four vector and live telemetry diagnosed */
  navigationConflictDiagnosed: boolean;
  /** Mission 5.4: Harmonic offset purged and true Earth return trajectory restored */
  courseCorrectionCompleted: boolean;
  /** Mission 5.5: Earth orbital approach corridor confirmed */
  earthApproachConfirmed: boolean;
  /** Mission 5.5: Final pre-entry shipboard diagnostics completed */
  finalDiagnosticsCompleted: boolean;
  /** Mission 5.5: High-gain Earth orbital communications handshake established */
  earthCommsEstablished: boolean;
  /** Mission 5.5: Earth return cinematic and final campaign ending completed */
  earthArrivalCompleted: boolean;
  /** Persistent flag marking campaign completion (preserved across Continue Exploring) */
  campaignCompleted: boolean;
  /** Elapsed time in spaceflight (seconds) used for smooth transit telemetry & Earth scale */
  flightElapsedSec: number;
  /** Normalized progress along the Saturn -> Earth transfer corridor (0.0 to 1.0) */
  earthDistanceProgress: number;
}

export interface SpaceflightHudSnapshot extends SerializedSpaceflightState {
  signalMysteryResolved: boolean;
  navigationConflictDetected: boolean;
  nearestStation: SpaceflightStationId | null;
  nearestStationDistance: number;
  canInitiateLaunch: boolean;
  launchBlockers: string[];
  canTriggerEarthArrival: boolean;
  trajectoryStatusLabel: string;
  signalStatusLabel: string;
}

export interface Chapter5EntryEligibility {
  eligible: boolean;
  ch4Completed: boolean;
  launchChecklistReady: boolean;
  finaleArmed: boolean;
  navigationCoreVerified: boolean;
  blockers: string[];
}

export function createDefaultSpaceflightState(): SerializedSpaceflightState {
  return {
    inSpaceflight: false,
    phase: 'surface_docked',
    departureConfirmed: false,
    launchSequenceCompleted: false,
    shipStatusInspected: false,
    lifeSupportMonitored: false,
    navSystemsChecked: false,
    coolantRoutingBalanced: false,
    thrusterTrimCalibrated: false,
    engineeringMaintenanceDone: false,
    observationWindowVisited: false,
    anomalousSignalDetected: false,
    commsConsoleInspected: false,
    archivedLogsCompared: false,
    signalSourceIsolated: false,
    navigationConflictActive: false,
    navigationConflictDiagnosed: false,
    courseCorrectionCompleted: false,
    earthApproachConfirmed: false,
    finalDiagnosticsCompleted: false,
    earthCommsEstablished: false,
    earthArrivalCompleted: false,
    campaignCompleted: false,
    flightElapsedSec: 0,
    earthDistanceProgress: 0,
  };
}
