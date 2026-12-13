/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../engine/types';
import { AssistanceCoordinator } from '../gameplay/assistance/AssistanceCoordinator';
import { SerializedNavigationState } from '../gameplay/navigation/NavigationTypes';
import type { ORICampaignContext } from '../story/campaign/CampaignTypes';
import {
  DEFAULT_NAVIGATION_MODE,
  getNavigationModeCapabilities,
  NavigationMode,
  normalizeNavigationMode,
} from './NavigationMode';
import {
  createNavigationConfig,
  NavigationConfig,
} from './NavigationConfig';
import {
  createCanonicalNova7Landmarks,
  DiscoveryState,
  LandmarkDefinition,
  LandmarkLayer,
  LandmarkRecord,
  LandmarkRegistry,
  LandmarkStateTransition,
} from './LandmarkRegistry';
import {
  ExplorationUpdateResult,
  HybridExplorationTracker,
} from './ExplorationTracker';
import {
  DiscoveryMap,
  DiscoveryMapSnapshot,
  MapFilterCategory,
  MapFilterState,
  MapObservationPin,
  PlayerMapMarker,
  TerrainElevationSampler,
} from './DiscoveryMap';
import {
  createCanonicalNova7SignalSources,
  RecordedSignalPattern,
  SignalNavigationSystem,
  SignalReading,
  SignalScanOutcome,
  SignalSourceDefinition,
  degreesToCompassSector,
} from './SignalNavigationSystem';
import {
  ActiveGuidance,
  GuidanceKind,
  RouteGuidance,
} from './RouteGuidance';
import {
  ContextualHintResult,
  HintEscalationLevel,
  HybridContextualHintSystem,
} from './ContextualHintSystem';
import { ORIContextManager, ORIObservation, ORIWorldContext } from './ORIContextManager';
import { ORIHintController } from './ORIHintController';
import {
  NavigationDiagnostics,
  NavigationDiagnosticsSnapshot,
} from './NavigationDiagnostics';

export interface NavigationObjectiveTarget {
  id: string;
  label: string;
  position: Vec3;
  layer: LandmarkLayer;
  objectiveId: string | null;
}

export interface NavigationFrameInput {
  dt: number;
  elapsedTimeSec: number;
  playerPos: Vec3;
  playerYaw: number;
  isUnderground: boolean;
  chapterId: string;
  chapterTitle: string;
  activeObjectiveId: string | null;
  activeObjectiveTitle: string | null;
  oxygenPercent: number;
  healthPercent: number;
  inSafeZone: boolean;
  suitDiagnosticCompleted: boolean;
  outpostPowerRestored: boolean;
  commsRepaired: boolean;
  objectiveTarget: NavigationObjectiveTarget | null;
  campaignContext?: ORICampaignContext;
}

/**
 * Quantized, UI-friendly HUD snapshot published to GameStateStore.
 * Carefully structured so React never re-renders at 60Hz when values haven't meaningfully changed.
 */
export interface HybridNavigationHudState {
  mode: NavigationMode;
  modeLabel: string;
  headingDegrees: number;
  compassSector: string;
  activeLayer: LandmarkLayer;
  /** Subtle nearby landmark awareness (only SURVEYED/DISCOVERED/INVESTIGATED; never UNKNOWN; suppressed in Immersive) */
  nearbyLandmark: {
    id: string;
    label: string;
    state: DiscoveryState;
    distanceMeters: number;
    bearingDegrees: number;
    relativeAngleDegrees: number;
  } | null;
  /** Live 142.8 MHz / environmental signal reading */
  signal: SignalReading;
  /** Active temporary or assisted guidance (null during normal exploration in Hybrid & Immersive modes!) */
  activeGuidance: ActiveGuidance | null;
  /** Most recent contextual hint issued by ORI */
  lastHint: ContextualHintResult | null;
  /** Discovery progress counters */
  discoveryCounts: {
    surveyedSectors: number;
    discoveredLandmarks: number;
    investigatedLandmarks: number;
    totalLandmarks: number;
  };
  /** Map filters currently active */
  mapFilters: MapFilterState;
  /** Number of custom player markers */
  playerMarkerCount: number;
  /** Number of recorded signal patterns */
  recordedSignalCount: number;
}

export interface NavigationManagerCallbacks {
  onDiscoveryTransition?: (transition: LandmarkStateTransition) => void;
  onOriObservation?: (observation: ORIObservation) => void;
  onGuidanceCleared?: (reason: 'arrived' | 'expired' | 'mode_disabled' | 'objective_completed' | 'manual') => void;
  onStateDirty?: (reason: string) => void;
}

export function createDefaultHybridNavigationHudState(
  mode: NavigationMode = DEFAULT_NAVIGATION_MODE
): HybridNavigationHudState {
  const caps = getNavigationModeCapabilities(mode);
  return {
    mode: caps.mode,
    modeLabel: caps.shortLabel,
    headingDegrees: 0,
    compassSector: 'N',
    activeLayer: 'surface',
    nearbyLandmark: null,
    signal: {
      detected: false,
      sourceId: null,
      sourceLabel: null,
      frequencyMhz: 142.8,
      intensity: 0,
      stability: 0,
      interference: 0,
      directionalCue: 'none',
      compassSector: null,
      rangeBand: 'none',
      alreadyRecorded: false,
      canRecordNow: false,
    },
    activeGuidance: null,
    lastHint: null,
    discoveryCounts: {
      surveyedSectors: 0,
      discoveredLandmarks: 1,
      investigatedLandmarks: 0,
      totalLandmarks: 13,
    },
    mapFilters: {
      landmarks: true,
      research_facilities: true,
      signal_anomalies: true,
      creature_observations: true,
      survival_resources: true,
      story_discoveries: true,
      player_markers: true,
    },
    playerMarkerCount: 0,
    recordedSignalCount: 0,
  };
}

/**
 * Single authoritative Hybrid Navigation Coordinator for LOST IN ORBIT.
 * Integrates landmarks, 4-stage discovery, discovery map, 142.8 MHz signal tracking,
 * optional route guidance, 4-level contextual hints, and ORI context — without
 * duplicating or replacing existing gameplay controllers.
 */
export class NavigationManager {
  public readonly config: NavigationConfig;
  public readonly landmarks: LandmarkRegistry;
  public readonly exploration: HybridExplorationTracker;
  public readonly map: DiscoveryMap;
  public readonly signals: SignalNavigationSystem;
  public readonly guidance: RouteGuidance;
  public readonly hints: HybridContextualHintSystem;
  public readonly oriContext: ORIContextManager;
  public readonly oriHints: ORIHintController;
  public readonly diagnostics: NavigationDiagnostics;

  private mode: NavigationMode;
  private callbacks: NavigationManagerCallbacks;
  private disposed = false;
  private lastFrameInput: NavigationFrameInput | null = null;
  private lastHudState: HybridNavigationHudState;
  private readonly reusableExplorationResult: ExplorationUpdateResult = {
    newlySurveyedSectors: [],
    transitions: [],
  };

  constructor(options?: {
    initialMode?: NavigationMode;
    config?: Partial<NavigationConfig>;
    landmarks?: LandmarkDefinition[];
    signalSources?: SignalSourceDefinition[];
    callbacks?: NavigationManagerCallbacks;
  }) {
    this.config = createNavigationConfig(options?.config);
    this.mode = normalizeNavigationMode(options?.initialMode ?? this.config.defaultMode);
    this.callbacks = options?.callbacks ?? {};

    this.landmarks = new LandmarkRegistry(
      options?.landmarks ?? createCanonicalNova7Landmarks()
    );
    this.exploration = new HybridExplorationTracker(this.landmarks, this.config);
    this.map = new DiscoveryMap(this.landmarks, this.exploration, this.config);
    this.signals = new SignalNavigationSystem(
      options?.signalSources ?? createCanonicalNova7SignalSources(),
      this.config
    );
    this.guidance = new RouteGuidance(this.config);
    this.hints = new HybridContextualHintSystem(this.config);
    this.oriContext = new ORIContextManager(this.config);
    this.oriHints = new ORIHintController(this.hints, this.oriContext);
    this.diagnostics = new NavigationDiagnostics();

    this.lastHudState = createDefaultHybridNavigationHudState(this.mode);
  }

  public attachAssistanceCoordinator(coordinator: AssistanceCoordinator | null): void {
    this.oriHints.attachAssistanceCoordinator(coordinator);
  }

  public setElevationSampler(sampler: TerrainElevationSampler | null): void {
    this.map.setElevationSampler(sampler);
    this.guidance.setElevationSampler(sampler);
  }

  public getMode(): NavigationMode {
    return this.mode;
  }

  public setMode(nextMode: NavigationMode): NavigationMode {
    if (this.disposed) return this.mode;
    const normalized = normalizeNavigationMode(nextMode);
    if (normalized === this.mode) return this.mode;
    this.mode = normalized;

    const caps = getNavigationModeCapabilities(this.mode);
    if (!caps.allowTemporaryGuidance && !caps.autoShowObjectiveDirection) {
      if (this.guidance.getActiveGuidance()) {
        this.guidance.clearGuidance();
        this.callbacks.onGuidanceCleared?.('mode_disabled');
      }
    } else if (this.mode === 'hybrid') {
      // Switching from Assisted -> Hybrid clears any non-temporary auto objective arrow
      const active = this.guidance.getActiveGuidance();
      if (active && !active.isTemporary) {
        this.guidance.clearGuidance();
        this.callbacks.onGuidanceCleared?.('mode_disabled');
      }
    }

    if (this.lastFrameInput) {
      this.syncAssistedGuidanceIfNeeded(this.lastFrameInput);
      this.lastHudState = this.buildHudState(this.lastFrameInput);
    } else {
      this.lastHudState = {
        ...this.lastHudState,
        mode: this.mode,
        modeLabel: caps.shortLabel,
        activeGuidance: this.guidance.getActiveGuidance(),
      };
    }

    return this.mode;
  }

  public getHudState(): HybridNavigationHudState {
    return this.lastHudState;
  }

  /**
   * Main simulation tick (invoked from GameEngine telemetry step).
   * Updates sector survey, landmark discovery transitions, signal reception,
   * optional route guidance, and returns the latest quantized HUD state.
   */
  public update(input: NavigationFrameInput): HybridNavigationHudState {
    if (this.disposed) return this.lastHudState;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;

    this.lastFrameInput = input;
    const layer: LandmarkLayer = input.isUnderground ? 'underground' : 'surface';

    // 1. Check objective completion/change to auto-clear stale guidance & reset hint escalation
    if (this.guidance.notifyObjectiveChanged(input.activeObjectiveId)) {
      this.callbacks.onGuidanceCleared?.('objective_completed');
    }

    // 2. Survey terrain sectors and evaluate landmark discovery proximity
    const expResult = this.exploration.recordPlayerPosition(
      input.playerPos,
      input.isUnderground,
      this.reusableExplorationResult
    );

    if (expResult.newlySurveyedSectors.length > 0) {
      this.callbacks.onStateDirty?.('navigation-sectors-surveyed');
    }

    for (let i = 0; i < expResult.transitions.length; i++) {
      const transition = expResult.transitions[i];
      this.callbacks.onDiscoveryTransition?.(transition);
      this.callbacks.onStateDirty?.('navigation-landmark-discovery');

      const obs = this.oriContext.evaluateLandmarkTransition(
        transition.landmark,
        transition.nextState,
        this.mode,
        input.elapsedTimeSec
      );
      if (obs) {
        this.callbacks.onOriObservation?.(obs);
      }
    }

    // 3. Evaluate live 142.8 MHz & planetary signal sources
    this.signals.evaluate(
      input.playerPos,
      input.playerYaw,
      input.isUnderground,
      input.elapsedTimeSec
    );

    // 4. Assisted-mode automatic objective guidance (ONLY when mode === 'assisted')
    this.syncAssistedGuidanceIfNeeded(input);

    // 5. Update active guidance (arrival check, slope check, timeout)
    const guidanceStep = this.guidance.update(
      input.dt,
      input.playerPos,
      input.playerYaw,
      input.isUnderground,
      this.mode
    );
    if (guidanceStep.cleared && guidanceStep.reason) {
      this.callbacks.onGuidanceCleared?.(guidanceStep.reason);
    }

    // 6. Refresh HUD snapshot
    this.lastHudState = this.buildHudState(input);

    const t1 = typeof performance !== 'undefined' ? performance.now() : 0;
    this.diagnostics.recordUpdateTiming(Math.max(0, t1 - t0));

    return this.lastHudState;
  }

  /**
   * Called by GameEngine when the player activates the Research Scanner [X].
   * Investigates nearby landmarks and attempts to record active signal waveforms.
   */
  public handleScannerPulse(
    playerPos: Vec3,
    playerYaw: number,
    isUnderground: boolean,
    scannedEntityId?: string
  ): {
    signalOutcome: SignalScanOutcome;
    landmarkTransitions: LandmarkStateTransition[];
  } {
    const landmarkTransitions = this.exploration.recordScanNearPosition(
      playerPos,
      isUnderground,
      scannedEntityId
    );
    const signalOutcome = this.signals.recordSignalScan(
      playerPos,
      playerYaw,
      isUnderground
    );

    if (signalOutcome.recorded && signalOutcome.pattern) {
      this.map.recordObservationPin({
        id: `sig_pin_${signalOutcome.pattern.sourceId}`,
        label: signalOutcome.pattern.label,
        subtitle: `${signalOutcome.pattern.frequencyMhz.toFixed(1)} MHz — ${signalOutcome.pattern.summary}`,
        filterCategory: 'signal_anomalies',
        position: signalOutcome.pattern.position,
        layer: signalOutcome.pattern.layer,
      });

      if (signalOutcome.pattern.landmarkId) {
        const t = this.exploration.recordLandmarkInvestigation(
          signalOutcome.pattern.landmarkId,
          'INVESTIGATED'
        );
        if (t) landmarkTransitions.push(t);
      }

      this.callbacks.onStateDirty?.('navigation-signal-recorded');
    }

    for (const transition of landmarkTransitions) {
      this.callbacks.onDiscoveryTransition?.(transition);
      this.callbacks.onStateDirty?.('navigation-landmark-investigated');
    }

    if (this.lastFrameInput) {
      this.lastHudState = this.buildHudState(this.lastFrameInput);
    }

    return { signalOutcome, landmarkTransitions };
  }

  /**
   * Records a discovered creature observation, mineral resource, or story log on the Discovery Map.
   */
  public recordDiscoveryPin(pin: MapObservationPin): void {
    if (this.disposed) return;
    this.map.recordObservationPin(pin);
  }

  /**
   * Advances a specific landmark (e.g., Outpost-04 when powered, Comms Array when repaired).
   */
  public markLandmarkState(
    landmarkId: string,
    targetState: Extract<DiscoveryState, 'SURVEYED' | 'DISCOVERED' | 'INVESTIGATED'>
  ): LandmarkStateTransition | null {
    if (this.disposed) return null;
    const t = this.exploration.recordLandmarkInvestigation(landmarkId, targetState);
    if (t) {
      this.callbacks.onDiscoveryTransition?.(t);
      this.callbacks.onStateDirty?.('navigation-landmark-state');
      if (this.lastFrameInput) {
        this.lastHudState = this.buildHudState(this.lastFrameInput);
      }
    }
    return t;
  }

  /**
   * Requests a progressive ORI contextual hint (Level 1 -> 2 -> 3 -> 4).
   */
  public requestContextualHint(options?: {
    forceLevel?: HintEscalationLevel;
    escalate?: boolean;
  }): ContextualHintResult | null {
    if (this.disposed || !this.lastFrameInput) return null;
    const input = this.lastFrameInput;
    const result = this.oriHints.requestContextualHint(
      {
        mode: this.mode,
        playerPos: input.playerPos,
        isUnderground: input.isUnderground,
        chapterId: input.chapterId,
        chapterTitle: input.chapterTitle,
        activeObjectiveId: input.activeObjectiveId,
        activeObjectiveTitle: input.activeObjectiveTitle,
        oxygenPercent: input.oxygenPercent,
        healthPercent: input.healthPercent,
        inSafeZone: input.inSafeZone,
        suitDiagnosticCompleted: input.suitDiagnosticCompleted,
        outpostPowerRestored: input.outpostPowerRestored,
        commsRepaired: input.commsRepaired,
        signalReading: this.signals.getLastReading(),
        landmarks: this.landmarks.getAll(),
        objectiveTarget: input.objectiveTarget,
        nowSec: input.elapsedTimeSec,
      },
      options
    );
    this.lastHudState = this.buildHudState(input);
    this.callbacks.onStateDirty?.('navigation-hint-requested');
    return result;
  }

  /**
   * Answers a player's question inside the ORI panel using live navigation context.
   */
  public askOriQuestion(query: string): string {
    if (this.disposed || !this.lastFrameInput) {
      return 'ORI telemetry link is initializing. Stand by.';
    }
    return this.oriHints.submitPlayerQuestion(query, this.buildOriContext(this.lastFrameInput));
  }

  /**
   * Explicitly requests temporary guidance toward a target (from Map, ORI hint, or HUD trigger).
   * Rejected in Immersive mode. Auto-clears on arrival, timeout, or objective completion in Hybrid mode.
   */
  public requestTemporaryGuidance(target?: {
    targetId: string;
    targetLabel: string;
    targetPosition: Vec3;
    layer: LandmarkLayer;
    kind?: GuidanceKind;
    associatedObjectiveId?: string | null;
  }): ActiveGuidance | null {
    if (this.disposed || !this.lastFrameInput) return null;
    const input = this.lastFrameInput;

    const resolvedTarget =
      target ??
      (input.objectiveTarget
        ? {
            targetId: input.objectiveTarget.id,
            targetLabel: input.objectiveTarget.label,
            targetPosition: input.objectiveTarget.position,
            layer: input.objectiveTarget.layer,
            kind: 'temporary_waypoint' as GuidanceKind,
            associatedObjectiveId: input.objectiveTarget.objectiveId,
          }
        : null);

    if (!resolvedTarget) return null;

    const active = this.guidance.requestGuidance({
      ...resolvedTarget,
      playerPosition: input.playerPos,
      playerYaw: input.playerYaw,
      isUnderground: input.isUnderground,
      mode: this.mode,
      isTemporary: true,
    });

    this.lastHudState = this.buildHudState(input);
    return active;
  }

  public clearGuidance(): void {
    if (this.guidance.getActiveGuidance()) {
      this.guidance.clearGuidance();
      this.callbacks.onGuidanceCleared?.('manual');
      if (this.lastFrameInput) {
        this.lastHudState = this.buildHudState(this.lastFrameInput);
      }
    }
  }

  public addPlayerMarker(
    label: string,
    position: Vec3,
    layer: LandmarkLayer = 'surface'
  ): PlayerMapMarker | null {
    if (this.disposed) return null;
    const marker = this.map.addPlayerMarker(label, position, layer);
    if (marker) {
      this.callbacks.onStateDirty?.('navigation-player-marker-added');
      if (this.lastFrameInput) {
        this.lastHudState = this.buildHudState(this.lastFrameInput);
      }
    }
    return marker;
  }

  public removePlayerMarker(id: string): boolean {
    if (this.disposed) return false;
    const active = this.guidance.getActiveGuidance();
    if (active && active.targetId === id) {
      this.guidance.clearGuidance();
      this.callbacks.onGuidanceCleared?.('manual');
    }
    const removed = this.map.removePlayerMarker(id);
    if (removed) {
      this.callbacks.onStateDirty?.('navigation-player-marker-removed');
      if (this.lastFrameInput) {
        this.lastHudState = this.buildHudState(this.lastFrameInput);
      }
    }
    return removed;
  }

  public toggleMapFilter(category: MapFilterCategory): MapFilterState {
    const next = this.map.toggleFilter(category);
    if (this.lastFrameInput) {
      this.lastHudState = this.buildHudState(this.lastFrameInput);
    } else {
      this.lastHudState = { ...this.lastHudState, mapFilters: next };
    }
    return next;
  }

  public buildMapSnapshot(layer?: LandmarkLayer): DiscoveryMapSnapshot {
    const activeLayer: LandmarkLayer =
      layer ?? (this.lastFrameInput?.isUnderground ? 'underground' : 'surface');
    const activeGuidance = this.guidance.getActiveGuidance();
    return this.map.buildSnapshot(
      activeLayer,
      activeGuidance ? activeGuidance.targetId : null
    );
  }

  public getRecordedSignalPatterns(): RecordedSignalPattern[] {
    return this.signals.getRecordedPatterns();
  }

  /**
   * Serializes hybrid navigation state into optional fields on SerializedNavigationState
   * so SaveGameV8 stays 100% schema-version-compatible.
   */
  public writeToSerializedState(baseState: SerializedNavigationState): SerializedNavigationState {
    const legacyDiscovered: Record<string, boolean> = {
      ...(baseState.discoveredLocations ?? {}),
    };
    for (const lm of this.landmarks.getDiscovered()) {
      legacyDiscovered[lm.id] = true;
    }
    return {
      ...baseState,
      discoveredLocations: legacyDiscovered,
      landmarkStates: this.landmarks.serializeDiscoveryStates(),
      surveyedSurfaceSectors: this.exploration.getSurveyedSectors('surface'),
      surveyedUndergroundSectors: this.exploration.getSurveyedSectors('underground'),
      recordedSignalIds: this.signals.getRecordedSignalIds(),
      playerMarkers: this.map.getPlayerMarkers(),
      shownHintIds: this.hints.getShownHintIds(),
    };
  }

  /**
   * Restores hybrid navigation state cleanly from either a legacy SaveGameV8 payload
   * (without Stage N1 optional fields) or an updated SaveGameV8 payload.
   */
  public restoreFromSerializedState(saved: SerializedNavigationState | undefined): void {
    this.guidance.clearGuidance();
    this.oriHints.clear();

    if (!saved) {
      this.landmarks.restoreDiscoveryStates(undefined, undefined);
      this.exploration.clear();
      this.signals.clear();
      this.map.restorePlayerMarkers(undefined);
      this.hints.restoreShownHintIds(undefined);
      return;
    }

    const legacyDiscoveredIds = saved.discoveredLocations
      ? Object.entries(saved.discoveredLocations)
          .filter(([, discovered]) => Boolean(discovered))
          .map(([id]) => id)
      : undefined;

    this.landmarks.restoreDiscoveryStates(
      saved.landmarkStates,
      legacyDiscoveredIds
    );
    this.exploration.restoreSurveyedSectors(
      saved.surveyedSurfaceSectors ?? saved.exploredSurfaceChunks,
      saved.surveyedUndergroundSectors ?? saved.exploredUndergroundChunks
    );
    this.signals.restoreRecordedSignalIds(saved.recordedSignalIds);
    this.map.restorePlayerMarkers(saved.playerMarkers);
    this.hints.restoreShownHintIds(saved.shownHintIds);

    // Re-populate recorded signal pins on the map
    for (const pattern of this.signals.getRecordedPatterns()) {
      this.map.recordObservationPin({
        id: `sig_pin_${pattern.sourceId}`,
        label: pattern.label,
        subtitle: `${pattern.frequencyMhz.toFixed(1)} MHz — ${pattern.summary}`,
        filterCategory: 'signal_anomalies',
        position: pattern.position,
        layer: pattern.layer,
      });
    }

    if (this.lastFrameInput) {
      this.lastHudState = this.buildHudState(this.lastFrameInput);
    }
  }

  public getDiagnosticsSnapshot(): NavigationDiagnosticsSnapshot {
    const counts = this.landmarks.getCounts();
    const reading = this.signals.getLastReading();
    const active = this.guidance.getActiveGuidance();
    const timing = this.diagnostics.getTiming();

    return {
      mode: this.mode,
      activeLayer: this.lastFrameInput?.isUnderground ? 'underground' : 'surface',
      landmarks: counts,
      surveyedSectors: {
        surface: this.exploration.getSurveyedSectors('surface').length,
        underground: this.exploration.getSurveyedSectors('underground').length,
      },
      playerMarkerCount: this.map.getPlayerMarkers().length,
      recordedSignalCount: this.signals.getRecordedPatterns().length,
      signalDetected: reading.detected,
      signalFrequencyMhz: reading.frequencyMhz,
      signalIntensity: reading.intensity,
      signalRangeBand: reading.rangeBand,
      hasActiveGuidance: active !== null,
      activeGuidanceKind: active ? active.kind : null,
      activeGuidanceTarget: active ? active.targetLabel : null,
      activeGuidanceTemporary: active ? active.isTemporary : false,
      hintRequestCount: this.oriHints.getState().requestCount,
      updateCount: timing.updateCount,
      lastUpdateMs: timing.lastUpdateMs,
      disposed: this.disposed,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.guidance.clearGuidance();
    this.oriHints.attachAssistanceCoordinator(null);
    this.oriHints.clear();
    this.map.setElevationSampler(null);
    this.guidance.setElevationSampler(null);
    this.map.clear();
    this.signals.clear();
    this.exploration.clear();
    this.landmarks.clear();
    this.diagnostics.reset();
    this.lastFrameInput = null;
  }

  private syncAssistedGuidanceIfNeeded(input: NavigationFrameInput): void {
    const caps = getNavigationModeCapabilities(this.mode);
    if (!caps.autoShowObjectiveDirection) return;

    const current = this.guidance.getActiveGuidance();
    // Respect player's own temporary waypoint if they pinned one explicitly
    if (current && current.isTemporary) return;

    if (!input.objectiveTarget) {
      if (current && !current.isTemporary) {
        this.guidance.clearGuidance();
      }
      return;
    }

    if (
      !current ||
      current.targetId !== input.objectiveTarget.id ||
      current.associatedObjectiveId !== input.objectiveTarget.objectiveId
    ) {
      this.guidance.requestGuidance({
        targetId: input.objectiveTarget.id,
        targetLabel: input.objectiveTarget.label,
        targetPosition: input.objectiveTarget.position,
        layer: input.objectiveTarget.layer,
        kind: 'temporary_waypoint',
        associatedObjectiveId: input.objectiveTarget.objectiveId,
        playerPosition: input.playerPos,
        playerYaw: input.playerYaw,
        isUnderground: input.isUnderground,
        mode: this.mode,
        isTemporary: false,
      });
    }
  }

  private buildOriContext(input: NavigationFrameInput): ORIWorldContext {
    return {
      mode: this.mode,
      playerPos: input.playerPos,
      isUnderground: input.isUnderground,
      chapterId: input.chapterId,
      chapterTitle: input.chapterTitle,
      activeObjectiveId: input.activeObjectiveId,
      activeObjectiveTitle: input.activeObjectiveTitle,
      oxygenPercent: input.oxygenPercent,
      healthPercent: input.healthPercent,
      inSafeZone: input.inSafeZone,
      suitDiagnosticCompleted: input.suitDiagnosticCompleted,
      outpostPowerRestored: input.outpostPowerRestored,
      commsRepaired: input.commsRepaired,
      signalReading: this.signals.getLastReading(),
      activeGuidance: this.guidance.getActiveGuidance(),
      visibleLandmarks: this.landmarks.getVisibleOnMap(),
      allLandmarks: this.landmarks.getAll(),
      recordedSignalCount: this.signals.getRecordedPatterns().length,
      surveyedSectorCount: this.exploration.getSnapshot().totalSurveyedSectors,
      nowSec: input.elapsedTimeSec,
      campaignContext: input.campaignContext,
    };
  }

  private buildHudState(input: NavigationFrameInput): HybridNavigationHudState {
    const caps = getNavigationModeCapabilities(this.mode);
    const layer: LandmarkLayer = input.isUnderground ? 'underground' : 'surface';
    const headingDegrees = Math.round(
      (((-input.playerYaw * 180) / Math.PI) % 360 + 360) % 360
    ) % 360;
    const compassSector = degreesToCompassSector(headingDegrees);

    let nearbyLandmark: HybridNavigationHudState['nearbyLandmark'] = null;
    if (caps.showNearbyLandmarkCue) {
      const nearest = this.exploration.findNearestVisibleLandmark(
        input.playerPos,
        layer,
        95
      );
      if (nearest) {
        const dx = nearest.landmark.position.x - input.playerPos.x;
        const dz = nearest.landmark.position.z - input.playerPos.z;
        const bearing = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360);
        const rel = Math.round(((bearing - headingDegrees + 540) % 360) - 180);
        nearbyLandmark = {
          id: nearest.landmark.id,
          label:
            nearest.landmark.state === 'SURVEYED'
              ? nearest.landmark.surveyedLabel
              : nearest.landmark.name,
          state: nearest.landmark.state,
          distanceMeters: Math.round(nearest.distance),
          bearingDegrees: bearing,
          relativeAngleDegrees: rel,
        };
      }
    }

    const counts = this.landmarks.getCounts();
    const expSnap = this.exploration.getSnapshot();
    const activeGuidance = this.guidance.getActiveGuidance();

    return {
      mode: this.mode,
      modeLabel: caps.shortLabel,
      headingDegrees,
      compassSector,
      activeLayer: layer,
      nearbyLandmark,
      signal: this.signals.getLastReading(),
      activeGuidance: activeGuidance ? { ...activeGuidance } : null,
      lastHint: this.oriHints.getState().lastHint,
      discoveryCounts: {
        surveyedSectors: expSnap.totalSurveyedSectors,
        discoveredLandmarks: counts.discovered + counts.investigated,
        investigatedLandmarks: counts.investigated,
        totalLandmarks: counts.total,
      },
      mapFilters: this.map.getFilters(),
      playerMarkerCount: this.map.getPlayerMarkers().length,
      recordedSignalCount: this.signals.getRecordedPatterns().length,
    };
  }
}
