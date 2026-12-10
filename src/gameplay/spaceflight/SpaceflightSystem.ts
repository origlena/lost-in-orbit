import {
  Chapter5EntryEligibility,
  createDefaultSpaceflightState,
  SerializedSpaceflightState,
  SpaceflightHudSnapshot,
  SpaceflightPhase,
  SpaceflightStationDefinition,
  SpaceflightStationId,
} from './SpaceflightTypes';
import { LaunchPrepSystem } from '../launch/LaunchPrepSystem';

export { createDefaultSpaceflightState };

export const SPACEFLIGHT_STATIONS: ReadonlyArray<SpaceflightStationDefinition> = [
  {
    id: 'cockpit_helm',
    name: 'Forward Cockpit Helm',
    shortLabel: 'Cockpit Helm',
    title: 'FORWARD COCKPIT HELM',
    subtitle: 'PRIMARY FLIGHT DECK & DIAGNOSTIC BUS',
    deckLocation: 'Forward Command Deck (Z -4.6)',
    actionLabel: 'Access Forward Cockpit Helm',
    promptAction: 'Access Forward Cockpit Helm',
    position: { x: 0, y: 1.15, z: -4.65 },
    interactionRadius: 2.5,
  },
  {
    id: 'navigation_console',
    name: 'Astrogation & Telemetry Console',
    shortLabel: 'Astrogation',
    title: 'ASTROGATION & TELEMETRY CONSOLE',
    subtitle: 'HELIOS-FOUR CORE & EARTH TRANSFER CORRIDOR',
    deckLocation: 'Port Command Station (X -2.5, Z -2.3)',
    actionLabel: 'Operate Astrogation Console',
    promptAction: 'Operate Astrogation Console',
    position: { x: -2.55, y: 1.15, z: -2.3 },
    interactionRadius: 2.35,
  },
  {
    id: 'comms_console',
    name: 'Deep-Space Communications Array',
    shortLabel: 'Comms Array',
    title: 'DEEP-SPACE COMMUNICATIONS ARRAY',
    subtitle: '142.8 MHz CARRIER ANALYZER & EARTH UPLINK',
    deckLocation: 'Starboard Command Station (X +2.5, Z -2.3)',
    actionLabel: 'Operate Comms & Signal Array',
    promptAction: 'Operate Comms & Signal Array',
    position: { x: 2.55, y: 1.15, z: -2.3 },
    interactionRadius: 2.35,
  },
  {
    id: 'engineering_station',
    name: 'Aft Engineering & Drive Manifold',
    shortLabel: 'Engineering',
    title: 'AFT ENGINEERING & DRIVE MANIFOLD',
    subtitle: 'COOLANT ROUTING & THRUSTER TRIM CONTROL',
    deckLocation: 'Aft Port Engineering Bay (X -2.5, Z +1.6)',
    actionLabel: 'Inspect Engineering Manifold',
    promptAction: 'Inspect Engineering Manifold',
    position: { x: -2.55, y: 1.15, z: 1.6 },
    interactionRadius: 2.4,
  },
  {
    id: 'life_support_panel',
    name: 'Life-Support & Cabin Scrubber Bay',
    shortLabel: 'Life Support',
    title: 'LIFE-SUPPORT & CABIN SCRUBBER BAY',
    subtitle: 'O2 RECYCLING, PRESSURE & THERMAL REGULATOR',
    deckLocation: 'Aft Starboard Bulkhead (X +2.5, Z +1.6)',
    actionLabel: 'Inspect Life-Support Telemetry',
    promptAction: 'Inspect Life-Support Telemetry',
    position: { x: 2.55, y: 1.15, z: 1.6 },
    interactionRadius: 2.4,
  },
  {
    id: 'observation_window',
    name: 'Panoramic Observation Viewport',
    shortLabel: 'Viewport',
    title: 'PANORAMIC OBSERVATION VIEWPORT',
    subtitle: 'SATURN DEPARTURE & EARTH HORIZON OPTICAL BAY',
    deckLocation: 'Forward Canopy Viewport (Z -5.6)',
    actionLabel: 'Look Through Observation Viewport',
    promptAction: 'Look Through Observation Viewport',
    position: { x: 1.65, y: 1.4, z: -4.4 },
    interactionRadius: 2.5,
  },
];

export class SpaceflightSystem {
  private state: SerializedSpaceflightState = createDefaultSpaceflightState();

  /**
   * Validates Chapter 5 entry eligibility against real persistent systems:
   * - Chapter 4 ('ch4_last_hope') must be completed (or in completedChapterIds)
   * - LaunchPrepSystem checklist must have all 8 items completed
   * - LaunchPrepSystem finale sequence must be completed (launch Ready)
   * - Navigation Core must be installed or present in inventory
   */
  public evaluateEntryEligibility(params: {
    completedChapterIds: string[];
    launchPrep: LaunchPrepSystem;
    hasNavCoreInInventory: boolean;
  }): Chapter5EntryEligibility {
    const ch4Completed = params.completedChapterIds.includes('ch4_last_hope');
    const launchState = params.launchPrep.getState();
    const checklist = params.launchPrep.buildChecklist();
    const launchChecklistReady = checklist.every((item) => item.completed);
    const finaleArmed =
      launchState.preLaunchChecklistVerified && launchState.finaleSequenceCompleted;
    const navigationCoreVerified =
      (launchState.navCoreVerified &&
        launchState.navArchiveDecoded &&
        launchState.earthReturnTrajectoryCalculated) ||
      params.hasNavCoreInInventory;

    const blockers: string[] = [];
    if (!ch4Completed) {
      blockers.push('Chapter 4: The Last Hope must be completed.');
    }
    if (!navigationCoreVerified) {
      blockers.push('Lost Navigation Core archive must be decoded in the spacecraft console.');
    }
    if (!launchChecklistReady) {
      blockers.push('All 8 spacecraft systems and launch infrastructure requirements must be online.');
    }
    if (!finaleArmed) {
      blockers.push('Pre-Launch Ignition Sequence must be armed at the spacecraft console.');
    }

    return {
      eligible:
        ch4Completed &&
        launchChecklistReady &&
        finaleArmed &&
        navigationCoreVerified,
      ch4Completed,
      launchChecklistReady,
      finaleArmed,
      navigationCoreVerified,
      blockers,
    };
  }

  public getState(): SerializedSpaceflightState {
    return { ...this.state };
  }

  public isInSpaceflight(): boolean {
    return this.state.inSpaceflight;
  }

  public isCampaignCompleted(): boolean {
    return this.state.campaignCompleted;
  }

  /**
   * Mission 5.1: Initiates launch from NOVA-7 once entry eligibility passes.
   */
  public initiateDeparture(): boolean {
    this.state.inSpaceflight = true;
    this.state.departureConfirmed = true;
    this.state.phase = 'launch_cinematic';
    this.state.earthDistanceProgress = Math.max(this.state.earthDistanceProgress, 0.08);
    return true;
  }

  /**
   * Mission 5.1 -> 5.2: Completes the launch liftoff cinematic and transitions into walkable spacecraft cabin.
   */
  public completeLaunchSequence(): void {
    this.state.inSpaceflight = true;
    this.state.departureConfirmed = true;
    this.state.launchSequenceCompleted = true;
    if (this.state.phase === 'surface_docked' || this.state.phase === 'launch_cinematic') {
      this.state.phase = 'deep_space_transit';
    }
    this.state.earthDistanceProgress = Math.max(this.state.earthDistanceProgress, 0.2);
  }

  /**
   * Mission 5.2: Inspect primary shipboard systems at Cockpit Helm.
   */
  public inspectShipStatus(): void {
    this.state.shipStatusInspected = true;
    this.recalculatePhase();
  }

  /**
   * Mission 5.2: Monitor oxygen recycling and cabin pressure at Life-Support Panel.
   */
  public monitorLifeSupport(): void {
    this.state.lifeSupportMonitored = true;
    this.recalculatePhase();
  }

  /**
   * Mission 5.2: Verify interplanetary transfer trajectory at Navigation Console.
   */
  public checkNavigationSystems(): void {
    this.state.navSystemsChecked = true;
    this.recalculatePhase();
  }

  /**
   * Mission 5.2: Hands-on engineering step 1 — equalize primary/secondary coolant loop pressure.
   */
  public balanceCoolantRouting(): void {
    this.state.coolantRoutingBalanced = true;
    if (this.state.coolantRoutingBalanced && this.state.thrusterTrimCalibrated) {
      this.state.engineeringMaintenanceDone = true;
    }
    this.recalculatePhase();
  }

  /**
   * Mission 5.2: Hands-on engineering step 2 — calibrate aft fusion drive gimbal trim.
   */
  public calibrateThrusterTrim(): void {
    this.state.thrusterTrimCalibrated = true;
    if (this.state.coolantRoutingBalanced && this.state.thrusterTrimCalibrated) {
      this.state.engineeringMaintenanceDone = true;
    }
    this.recalculatePhase();
  }

  /**
   * Mission 5.2: Observe receding Saturn and distant Earth target from the Observation Viewport.
   */
  public visitObservationWindow(): void {
    this.state.observationWindowVisited = true;
    this.recalculatePhase();
  }

  public isDeepSpaceChecklistComplete(): boolean {
    return (
      this.state.shipStatusInspected &&
      this.state.lifeSupportMonitored &&
      this.state.navSystemsChecked &&
      this.state.engineeringMaintenanceDone &&
      this.state.observationWindowVisited
    );
  }

  /**
   * Mission 5.3: Inspect Communications Console to analyze the repeating 142.8 MHz carrier.
   */
  public inspectCommsConsole(): void {
    this.state.anomalousSignalDetected = true;
    this.state.commsConsoleInspected = true;
    this.recalculatePhase();
  }

  /**
   * Mission 5.3: Cross-reference embedded carrier waveform against Ch 2-4 Helios-Four archives.
   */
  public compareArchivedLogs(): boolean {
    if (!this.state.commsConsoleInspected) {
      this.state.commsConsoleInspected = true;
      this.state.anomalousSignalDetected = true;
    }
    this.state.archivedLogsCompared = true;
    this.recalculatePhase();
    return true;
  }

  /**
   * Mission 5.3: Isolate the 142.8 MHz carrier harmonic and decode the full Helios-Four evacuation beacon.
   */
  public isolateSignalSource(): boolean {
    if (!this.state.archivedLogsCompared) return false;
    this.state.signalSourceIsolated = true;
    this.state.navigationConflictActive = true;
    this.recalculatePhase();
    return true;
  }

  /**
   * Mission 5.4: Diagnose the astrogation drift caused by the embedded 142.8 MHz harmonic loop.
   */
  public diagnoseNavigationConflict(): boolean {
    if (!this.state.signalSourceIsolated) return false;
    this.state.navigationConflictActive = true;
    this.state.navigationConflictDiagnosed = true;
    this.recalculatePhase();
    return true;
  }

  /**
   * Mission 5.4: Purge the Helios-Four return-to-origin harmonic offset and lock onto live Earth telemetry.
   */
  public completeCourseCorrection(): boolean {
    if (!this.state.navigationConflictDiagnosed) return false;
    this.state.courseCorrectionCompleted = true;
    this.state.navigationConflictActive = false;
    this.recalculatePhase();
    return true;
  }

  /**
   * Mission 5.5: Confirm final Earth orbital approach corridor at Navigation or Cockpit Helm.
   */
  public confirmEarthApproach(): boolean {
    if (!this.state.courseCorrectionCompleted) return false;
    this.state.earthApproachConfirmed = true;
    this.recalculatePhase();
    return true;
  }

  /**
   * Mission 5.5: Run final pre-entry hull, thermal shield, and drive diagnostics.
   */
  public runFinalDiagnostics(): boolean {
    if (!this.state.courseCorrectionCompleted) return false;
    this.state.finalDiagnosticsCompleted = true;
    this.recalculatePhase();
    return true;
  }

  /**
   * Mission 5.5: Establish high-gain orbital handshake with Earth Deep-Space Network at Comms Console.
   */
  public establishEarthComms(): boolean {
    if (!this.state.courseCorrectionCompleted) return false;
    this.state.earthCommsEstablished = true;
    this.recalculatePhase();
    return true;
  }

  public isReadyForEarthReturnCinematic(): boolean {
    return (
      this.state.courseCorrectionCompleted &&
      this.state.earthApproachConfirmed &&
      this.state.finalDiagnosticsCompleted &&
      this.state.earthCommsEstablished
    );
  }

  /**
   * Mission 5.5: Begin the final Earth Return cinematic sequence.
   */
  public startEarthReturnCinematic(): boolean {
    if (!this.isReadyForEarthReturnCinematic()) return false;
    this.state.phase = 'earth_return_cinematic';
    this.state.earthDistanceProgress = 0.96;
    return true;
  }

  /**
   * Mission 5.5: Complete the Earth Return cinematic and mark the campaign as permanently completed.
   */
  public completeEarthReturn(): void {
    this.state.earthApproachConfirmed = true;
    this.state.finalDiagnosticsCompleted = true;
    this.state.earthCommsEstablished = true;
    this.state.earthArrivalCompleted = true;
    this.state.campaignCompleted = true;
    this.state.phase = 'campaign_completed';
    this.state.earthDistanceProgress = 1.0;
  }

  public completeEarthArrival(): void {
    this.completeEarthReturn();
  }

  public reset(): void {
    this.state = createDefaultSpaceflightState();
  }

  public update(dt: number): void {
    if (!this.state.inSpaceflight) return;
    this.state.flightElapsedSec += Math.max(0, dt);

    // Smoothly advance visual Earth approach progress towards the current phase target
    const targetProgress = this.getTargetDistanceProgress();
    if (this.state.earthDistanceProgress < targetProgress) {
      this.state.earthDistanceProgress = Math.min(
        targetProgress,
        this.state.earthDistanceProgress + dt * 0.04
      );
    }
  }

  private getTargetDistanceProgress(): number {
    if (this.state.campaignCompleted || this.state.earthArrivalCompleted) return 1.0;
    if (this.state.phase === 'earth_return_cinematic') return 0.98;
    if (this.isReadyForEarthReturnCinematic()) return 0.9;
    if (this.state.courseCorrectionCompleted) return 0.78;
    if (this.state.signalSourceIsolated) return 0.58;
    if (this.isDeepSpaceChecklistComplete()) return 0.42;
    if (this.state.launchSequenceCompleted) return 0.25;
    if (this.state.departureConfirmed) return 0.12;
    return 0.0;
  }

  private recalculatePhase(): void {
    if (!this.state.inSpaceflight) {
      this.state.phase = 'surface_docked';
      return;
    }
    if (this.state.campaignCompleted || this.state.earthArrivalCompleted) {
      this.state.phase = 'campaign_completed';
      this.state.earthDistanceProgress = 1.0;
      return;
    }
    if (this.state.courseCorrectionCompleted) {
      this.state.phase = 'earth_approach';
      this.state.earthDistanceProgress = Math.max(this.state.earthDistanceProgress, 0.75);
      return;
    }
    if (this.state.signalSourceIsolated) {
      this.state.phase = 'course_correction';
      this.state.earthDistanceProgress = Math.max(this.state.earthDistanceProgress, 0.55);
      return;
    }
    if (this.isDeepSpaceChecklistComplete()) {
      this.state.anomalousSignalDetected = true;
      this.state.phase = 'signal_analysis';
      this.state.earthDistanceProgress = Math.max(this.state.earthDistanceProgress, 0.4);
      return;
    }
    if (this.state.launchSequenceCompleted) {
      this.state.phase = 'deep_space_transit';
      this.state.earthDistanceProgress = Math.max(this.state.earthDistanceProgress, 0.22);
    }
  }

  public getStationDefinitions(): SpaceflightStationDefinition[] {
    return [...SPACEFLIGHT_STATIONS];
  }

  public getNearestStation(
    playerPos: { x: number; y: number; z: number }
  ): (SpaceflightStationDefinition & { distance: number }) | null {
    if (!this.state.inSpaceflight) return null;
    let best: SpaceflightStationDefinition | null = null;
    let bestDistSq = Infinity;

    for (const station of SPACEFLIGHT_STATIONS) {
      const dx = playerPos.x - station.position.x;
      const dz = playerPos.z - station.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= station.interactionRadius * station.interactionRadius && distSq < bestDistSq) {
        best = station;
        bestDistSq = distSq;
      }
    }
    return best ? { ...best, distance: Math.sqrt(bestDistSq) } : null;
  }

  public getHudSnapshot(params: {
    playerPos: { x: number; y: number; z: number };
    completedChapterIds: string[];
    launchPrep: LaunchPrepSystem;
    hasNavCoreInInventory: boolean;
  }): SpaceflightHudSnapshot {
    const eligibility = this.evaluateEntryEligibility({
      completedChapterIds: params.completedChapterIds,
      launchPrep: params.launchPrep,
      hasNavCoreInInventory: params.hasNavCoreInInventory,
    });
    const nearest = this.getNearestStation(params.playerPos);

    let trajectoryStatusLabel = 'DOCKED ON NOVA-7 LAUNCH PAD';
    if (this.state.inSpaceflight) {
      if (this.state.earthArrivalCompleted || this.state.campaignCompleted) {
        trajectoryStatusLabel = 'HIGH EARTH ORBIT · ARRIVAL CONFIRMED';
      } else if (this.state.courseCorrectionCompleted) {
        trajectoryStatusLabel = 'NOMINAL · EARTH CORRIDOR LOCKED (0.00° DRIFT)';
      } else if (this.state.navigationConflictActive) {
        trajectoryStatusLabel = 'WARNING · +14.2° HARMONIC DRIFT TOWARD NOVA-7';
      } else {
        trajectoryStatusLabel = 'TRANSIT · SATURN TO EARTH TRANSFER CORRIDOR';
      }
    }

    let signalStatusLabel = '142.8 MHz CARRIER STANDBY';
    if (this.state.signalSourceIsolated) {
      signalStatusLabel = '142.8 MHz DECODED · HELIOS-FOUR QUARANTINE BEACON';
    } else if (this.state.anomalousSignalDetected) {
      signalStatusLabel = '142.8 MHz ACTIVE · EMBEDDED IN NAV ARCHIVE';
    }

    return {
      ...this.state,
      signalMysteryResolved: this.state.signalSourceIsolated,
      navigationConflictDetected: this.state.navigationConflictActive,
      nearestStation: nearest ? nearest.id : null,
      nearestStationDistance: nearest ? nearest.distance : 99,
      canInitiateLaunch: !this.state.inSpaceflight && eligibility.eligible,
      launchBlockers: eligibility.blockers,
      canTriggerEarthArrival: this.isReadyForEarthReturnCinematic(),
      trajectoryStatusLabel,
      signalStatusLabel,
    };
  }

  public exportState(): SerializedSpaceflightState {
    return this.serialize();
  }

  public restoreState(saved?: Partial<SerializedSpaceflightState> | null): void {
    this.restore(saved);
  }

  public serialize(): SerializedSpaceflightState {
    return { ...this.state };
  }

  public restore(saved?: Partial<SerializedSpaceflightState> | null): void {
    const defaults = createDefaultSpaceflightState();
    if (!saved) {
      this.state = defaults;
      return;
    }
    this.state = {
      inSpaceflight: Boolean(saved.inSpaceflight),
      phase: this.sanitizePhase(saved.phase, Boolean(saved.inSpaceflight)),
      departureConfirmed: Boolean(saved.departureConfirmed),
      launchSequenceCompleted: Boolean(saved.launchSequenceCompleted),
      shipStatusInspected: Boolean(saved.shipStatusInspected),
      lifeSupportMonitored: Boolean(saved.lifeSupportMonitored),
      navSystemsChecked: Boolean(saved.navSystemsChecked),
      coolantRoutingBalanced: Boolean(saved.coolantRoutingBalanced),
      thrusterTrimCalibrated: Boolean(saved.thrusterTrimCalibrated),
      engineeringMaintenanceDone:
        Boolean(saved.engineeringMaintenanceDone) ||
        (Boolean(saved.coolantRoutingBalanced) && Boolean(saved.thrusterTrimCalibrated)),
      observationWindowVisited: Boolean(saved.observationWindowVisited),
      anomalousSignalDetected: Boolean(saved.anomalousSignalDetected),
      commsConsoleInspected: Boolean(saved.commsConsoleInspected),
      archivedLogsCompared: Boolean(saved.archivedLogsCompared),
      signalSourceIsolated: Boolean(saved.signalSourceIsolated),
      navigationConflictActive: Boolean(saved.navigationConflictActive),
      navigationConflictDiagnosed: Boolean(saved.navigationConflictDiagnosed),
      courseCorrectionCompleted: Boolean(saved.courseCorrectionCompleted),
      earthApproachConfirmed: Boolean(saved.earthApproachConfirmed),
      finalDiagnosticsCompleted: Boolean(saved.finalDiagnosticsCompleted),
      earthCommsEstablished: Boolean(saved.earthCommsEstablished),
      earthArrivalCompleted: Boolean(saved.earthArrivalCompleted),
      campaignCompleted: Boolean(saved.campaignCompleted),
      flightElapsedSec:
        typeof saved.flightElapsedSec === 'number' && Number.isFinite(saved.flightElapsedSec)
          ? Math.max(0, saved.flightElapsedSec)
          : 0,
      earthDistanceProgress:
        typeof saved.earthDistanceProgress === 'number' && Number.isFinite(saved.earthDistanceProgress)
          ? Math.max(0, Math.min(1, saved.earthDistanceProgress))
          : 0,
    };

    // If saved during launch_cinematic or earth_return_cinematic, ensure reload puts player in a stable playable state
    if (this.state.inSpaceflight && this.state.phase === 'launch_cinematic') {
      this.state.launchSequenceCompleted = true;
      this.state.phase = 'deep_space_transit';
    }
    if (this.state.inSpaceflight && this.state.phase === 'earth_return_cinematic') {
      if (this.state.campaignCompleted || this.state.earthArrivalCompleted) {
        this.state.phase = 'campaign_completed';
      } else {
        this.state.phase = 'earth_approach';
      }
    }
    this.recalculatePhase();
  }

  private sanitizePhase(raw: unknown, inSpaceflight: boolean): SpaceflightPhase {
    const valid: SpaceflightPhase[] = [
      'surface_docked',
      'launch_cinematic',
      'deep_space_transit',
      'signal_analysis',
      'course_correction',
      'earth_approach',
      'earth_return_cinematic',
      'campaign_completed',
    ];
    if (typeof raw === 'string' && (valid as string[]).includes(raw)) {
      return raw as SpaceflightPhase;
    }
    return inSpaceflight ? 'deep_space_transit' : 'surface_docked';
  }
}
