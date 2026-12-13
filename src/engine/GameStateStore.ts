import { SubtitleHudState } from '../audio/VoiceManager';
import {
  BaseHudState,
  BaseStructureId,
  StorageHudState,
} from '../gameplay/base/BaseTypes';
import { STORAGE_CONTAINER_SLOTS } from '../gameplay/base/BaseRegistry';
import { createEmptySlot } from '../gameplay/inventory/InventorySlot';
import { EquipmentSlot, ItemId } from '../gameplay/inventory/ItemTypes';
import {
  createDefaultLaunchPrepState,
  FUEL_CELLS_REQUIRED,
  LaunchPrepHudSnapshot,
} from '../gameplay/launch/LaunchPrepTypes';
import {
  createDefaultOutpostState,
  OUTPOST_ANCHOR_XZ,
  OUTPOST_PLATEAU_HEIGHT,
  OUTPOST_RESEARCH_LOG_IDS,
  OutpostHudSnapshot,
} from '../gameplay/outpost/OutpostTypes';
import { PersistenceHudState } from '../gameplay/persistence/PersistenceTypes';
import { ObjectiveHudState } from '../gameplay/progression/ObjectiveTracker';
import { ShipHudState } from '../gameplay/ship/ShipTypes';
import { CAMPAIGN_TITLE, SETTING_NAME } from '../gameplay/story/CampaignData';
import {
  createDefaultCreatureState,
  SerializedCreatureState,
} from '../gameplay/creatures/CreatureTypes';
import {
  createDefaultSpaceflightState,
  SpaceflightHudSnapshot,
  SpaceflightStationId,
} from '../gameplay/spaceflight/SpaceflightTypes';
import {
  CinematicHudState,
  StoryHudState,
  TransmissionSequenceHud,
} from '../gameplay/story/StoryTypes';
import {
  createDefaultUndergroundState,
  SUBGLACIAL_SURFACE_Y,
  UNDERGROUND_LOG_IDS,
  UndergroundHudSnapshot,
} from '../gameplay/underground/UndergroundTypes';
import { NavigationGuidance } from '../gameplay/navigation/NavigationGuidanceSystem';
import {
  createDefaultHybridNavigationHudState,
  HybridNavigationHudState,
} from '../navigation/NavigationManager';
import { CAMPAIGN_20_CHAPTERS, CAMPAIGN_ACTS } from '../story/campaign/ChapterDefinition';
import type { CampaignHudState } from '../story/campaign/CampaignTypes';
import { createDefaultMysteryBoardHudState } from '../story/investigation/MysteryBoardManager';
import type { MysteryBoardHudState } from '../story/investigation/MysteryBoardTypes';
import { CAMPAIGN_EVIDENCE_DEFINITIONS } from '../story/campaign/EvidenceContracts';
import { createIdleCinematicHudState } from '../cinematic/OpeningCinematic';
import { ChunkCoord } from '../world/VoxelCoordinates';
import { VoxelBlockType } from '../world/VoxelTypes';
import { AssetDebugHudState } from '../assets/AssetDiagnostics';
import { WorldRuntimeType } from '../world/runtime/WorldRuntimeTypes';
import { DEFAULT_GAME_SETTINGS, GameSettings } from './SettingsTypes';
import {
  ActionFeedbackHud,
  CameraMode,
  GameState,
  HOTBAR_BLOCKS,
  HudSnapshot,
  InputMode,
  InteractionPromptHud,
  InventoryHudState,
  OutpostModalKind,
  PlanetaryMapHudState,
  SurvivalHudState,
  TargetBlockHudInfo,
  TerrainDebugHudState,
  UndergroundModalKind,
  Vec3,
} from './types';

type Listener = (snapshot: HudSnapshot) => void;

function createDefaultSurvival(): SurvivalHudState {
  return {
    health: 100,
    maxHealth: 100,
    healthPercent: 100,
    isDead: false,
    oxygen: 100,
    maxOxygen: 100,
    oxygenPercent: 100,
    oxygenWarning: 'none',
    inSafeZone: true,
    safeZoneName: 'Landing Pod Life Support',
    isRefilling: false,
    nearWorkstation: true,
  };
}

function createDefaultInventory(): InventoryHudState {
  return {
    isOpen: false,
    hotbarSize: 6,
    selectedSlot: 0,
    slots: Array.from({ length: 24 }, (_, i) => createEmptySlot(i)),
    equipment: {
      [EquipmentSlot.OXYGEN_TANK]: ItemId.STANDARD_O2_TANK,
      [EquipmentSlot.SUIT_MOD]: null,
    },
    itemCounts: {},
  };
}

function createDefaultShip(): ShipHudState {
  return {
    isPanelOpen: false,
    inRange: false,
    distance: 99,
    repairedCount: 0,
    totalCount: 3,
    visualState: {
      hullRepaired: false,
      airlockOpen: false,
      powerRestored: false,
      lifeSupportActive: false,
      repairedCount: 0,
      totalCount: 3,
    },
    systems: [],
  };
}

function createDefaultBase(): BaseHudState {
  return {
    buildMode: false,
    selectedStructureId: BaseStructureId.BASE_FLOOR,
    rotationQuarterTurns: 0,
    canPlacePreview: false,
    previewReason: null,
    structureCount: 0,
    power: {
      totalGenerated: 0,
      totalConsumed: 0,
      totalDemand: 0,
      netPower: 0,
      generatorCount: 0,
      activeHabitatCount: 0,
      totalHabitatCount: 0,
      activeFuelStationCount: 0,
      totalFuelStationCount: 0,
    },
  };
}

function createDefaultStorage(): StorageHudState {
  return {
    isOpen: false,
    containerId: null,
    containerName: 'Storage Container',
    capacity: STORAGE_CONTAINER_SLOTS,
    usedSlots: 0,
    slots: Array.from({ length: STORAGE_CONTAINER_SLOTS }, (_, i) =>
      createEmptySlot(i)
    ),
  };
}

function createDefaultObjectives(): ObjectiveHudState {
  return {
    currentStepIndex: 0,
    completedCount: 0,
    totalCount: 7,
    currentLabel: 'Gather Resources & Craft Components',
    currentHint:
      'Harvest Basalt & Aether Crystal deposits, then open Cargo [E] to craft components',
    allCompleted: false,
    steps: [],
  };
}

function createDefaultPersistence(): PersistenceHudState {
  return {
    storageAvailable: true,
    status: 'idle',
    hasSave: false,
    saveSummary: null,
    lastSavedAt: null,
    isRestoring: false,
    errorMessage: null,
    recoveryNotice: null,
  };
}

function createDefaultStory(): StoryHudState {
  return {
    campaignTitle: CAMPAIGN_TITLE,
    settingName: SETTING_NAME,
    currentChapterId: 'ch1_alone_on_nova7',
    currentChapterNumber: 1,
    currentChapterTitle: 'Alone on NOVA-7',
    chapterCompleted: false,
    chapterCompletedIds: [],
    chapter3Unlocked: false,
    chapter4Unlocked: false,
    chapter5Unlocked: false,
    activeMission: null,
    completedMissionIds: [],
    unlockedJournalIds: ['log_mission_manifest'],
    discoveredLocations: [],
    activeTutorial: null,
    completedTutorialIds: [],
    activeDialogue: null,
    notification: null,
    activeChapterIntro: null,
    isJournalOpen: false,
    cinematicCompleted: false,
    suitDiagnosticCompleted: false,
  };
}

function createDefaultLaunchPrep(): LaunchPrepHudSnapshot {
  return {
    ...createDefaultLaunchPrepState(),
    hasLostNavCoreInInventory: false,
    baseFuelStationTotal: 0,
    baseFuelStationActive: 0,
    baseGridNetPower: 0,
    baseGridGenerated: 0,
    baseFuelPowerReady: false,
    fuelCellsRequired: FUEL_CELLS_REQUIRED,
    checklist: [],
    completedChecklistCount: 0,
    totalChecklistCount: 8,
    readinessPercent: 0,
    allSystemsReadyForFinale: false,
    diagnosticsSummary: 'Run Flight Diagnostics at Spacecraft Console',
  };
}

function createDefaultSpaceflight(): SpaceflightHudSnapshot {
  return {
    ...createDefaultSpaceflightState(),
    signalMysteryResolved: false,
    navigationConflictDetected: false,
    nearestStation: null,
    nearestStationDistance: 99,
    canInitiateLaunch: false,
    launchBlockers: [],
    canTriggerEarthArrival: false,
    trajectoryStatusLabel: 'DOCKED ON NOVA-7 LAUNCH PAD',
    signalStatusLabel: '142.8 MHz CARRIER STANDBY',
  };
}

function createDefaultOutpost(): OutpostHudSnapshot {
  const anchor = {
    x: OUTPOST_ANCHOR_XZ.x,
    y: OUTPOST_PLATEAU_HEIGHT,
    z: OUTPOST_ANCHOR_XZ.z,
  };
  return {
    ...createDefaultOutpostState(),
    anchor,
    commsArrayPosition: {
      x: anchor.x + 12.2,
      y: anchor.y,
      z: anchor.z - 1.0,
    },
    recoveredLogCount: 0,
    totalLogCount: OUTPOST_RESEARCH_LOG_IDS.length,
    allLogsRecovered: false,
    currentRoom: 'exterior',
    distanceToOutpost: 85,
    bearingDegrees: 10,
  };
}

function createDefaultUnderground(): UndergroundHudSnapshot {
  return {
    ...createDefaultUndergroundState(),
    currentRoom: 'surface',
    inUnderground: false,
    inUnstableIceHazard: false,
    hazardWarningActive: false,
    hazardGraceRemaining: 0.75,
    archivedLogCount: 0,
    totalLogCount: UNDERGROUND_LOG_IDS.length,
    elevatorAtTop: true,
    elevatorAtBottom: false,
  };
}

function createDefaultMap(): PlanetaryMapHudState {
  const anchor = {
    x: OUTPOST_ANCHOR_XZ.x,
    y: OUTPOST_PLATEAU_HEIGHT,
    z: OUTPOST_ANCHOR_XZ.z,
  };
  return {
    isOpen: false,
    playerPos: { x: 0.5, y: 7, z: 1.5 },
    playerYaw: 0,
    landingPodPos: { x: 0.5, y: 7, z: -7.5 },
    spacecraftPos: { x: 10.5, y: 7, z: -17.5 },
    outpostPos: anchor,
    commsArrayPos: { x: anchor.x + 12.2, y: anchor.y, z: anchor.z - 1.0 },
    baseStructures: [],
  };
}

function createDefaultCampaignHudState(): CampaignHudState {
  const first = CAMPAIGN_20_CHAPTERS[0];
  const act1 = CAMPAIGN_ACTS[0];
  const actMap = new Map(CAMPAIGN_ACTS.map((a) => [a.id, a]));
  return {
    currentActId: act1.id,
    currentActNumber: act1.number,
    currentActRoman: act1.romanNumeral,
    currentActTitle: act1.title,
    currentChapterId: first.id,
    currentChapterNumber: first.number,
    currentChapterTitle: first.title,
    currentChapterSummary: first.narrativeSummary,
    currentChapterImplementationStatus: first.implementationStatus,
    completedChapterCount: 0,
    totalChapterCount: CAMPAIGN_20_CHAPTERS.length,
    activeObjectives: first.mainObjectives.map((obj) => ({
      id: obj.id,
      title: obj.title,
      description: obj.description,
      category: obj.category,
      required: obj.required,
      state: 'ACTIVE',
      currentCount: 0,
      targetCount: Math.max(1, obj.targetCount),
      landmarkId: obj.landmarkId,
    })),
    activePrimaryObjectiveTitle: first.mainObjectives[0]?.title ?? null,
    activePrimaryObjectiveDescription: first.mainObjectives[0]?.description ?? null,
    mainObjectivesCompleted: 0,
    mainObjectivesTotal: first.mainObjectives.length,
    unlockedEvidenceCount: 0,
    totalEvidenceCount: CAMPAIGN_EVIDENCE_DEFINITIONS.length,
    campaignCompleted: false,
    recentFeedback: null,
    chapters: CAMPAIGN_20_CHAPTERS.map((ch, idx) => {
      const chAct = actMap.get(ch.actId);
      return {
        id: ch.id,
        number: ch.number,
        title: ch.title,
        actId: ch.actId,
        actRoman: chAct?.romanNumeral ?? 'I',
        actTitle: chAct?.title ?? '',
        state: idx === 0 ? 'ACTIVE' : 'LOCKED',
        implementationStatus: ch.implementationStatus,
        narrativeSummary: ch.narrativeSummary,
        endingBeat: ch.endingBeat,
        unlockDescription: ch.unlockCondition.description,
        mainObjectiveCompleted: 0,
        mainObjectiveTotal: ch.mainObjectives.length,
        optionalDiscoveryCompleted: 0,
        optionalDiscoveryTotal: ch.optionalDiscoveries.length,
      };
    }),
  };
}

/**
 * Observable store bridging the 60fps simulation engine and React UI.
 * Avoids 60Hz React re-renders by diffing discrete HUD values and throttling telemetry updates.
 */
export class GameStateStore {
  private snapshot: HudSnapshot;
  private listeners = new Set<Listener>();
  private feedbackCounter = 0;

  constructor(initial?: Partial<HudSnapshot>) {
    this.snapshot = {
      gameState: GameState.LOADING,
      inputMode: InputMode.MENU,
      cameraMode: CameraMode.THIRD_PERSON,
      worldRuntimeType: 'terrain',
      terrainDebug: null,
      assetDebug: null,
      pointerLocked: false,
      muted: false,
      isSettingsOpen: false,
      settings: { ...DEFAULT_GAME_SETTINGS },
      subtitle: null,
      loadingProgress: 0,
      loadingStage: 'Initializing orbital framework',
      playerCoords: { x: 0, y: 0, z: 0 },
      playerChunk: { x: 0, z: 0 },
      grounded: true,
      chunkCount: 0,
      streamingChunks: 0,
      selectedSlot: 0,
      selectedBlock: HOTBAR_BLOCKS[0],
      targetBlock: null,
      interactionPrompt: null,
      actionFeedback: null,
      survival: createDefaultSurvival(),
      inventory: createDefaultInventory(),
      ship: createDefaultShip(),
      base: createDefaultBase(),
      storage: createDefaultStorage(),
      objectives: createDefaultObjectives(),
      persistence: createDefaultPersistence(),
      story: createDefaultStory(),
      outpost: createDefaultOutpost(),
      underground: createDefaultUnderground(),
      launchPrep: createDefaultLaunchPrep(),
      spaceflight: createDefaultSpaceflight(),
      map: createDefaultMap(),
      activeOutpostModal: null,
      activeUndergroundModal: null,
      activeSpaceflightStation: null,
      isCampaignEndingOpen: false,
      activeTransmission: null,
      cinematic: createIdleCinematicHudState(),
      webglError: null,
      isOriCompanionOpen: false,
      isResearchDatabaseOpen: false,
      isStoryCodexOpen: false,
      isCreatureGuideOpen: false,
      creatureState: createDefaultCreatureState(),
      navigationGuidance: null,
      hybridNavigation: createDefaultHybridNavigationHudState(),
      campaign: createDefaultCampaignHudState(),
      isMysteryBoardOpen: false,
      mysteryBoard: createDefaultMysteryBoardHudState(),
      ...initial,
    };
    this.syncBodyState(this.snapshot.gameState);
  }

  public getSnapshot(): HudSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  public setGameState(next: GameState): void {
    if (this.snapshot.gameState === next) return;
    this.snapshot = { ...this.snapshot, gameState: next };
    this.syncBodyState(next);
    this.emit();
  }

  public setLoading(progress: number, stage: string): void {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    if (
      this.snapshot.loadingProgress === clamped &&
      this.snapshot.loadingStage === stage
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      loadingProgress: clamped,
      loadingStage: stage,
    };
    this.emit();
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.snapshot.cameraMode === mode) return;
    this.snapshot = { ...this.snapshot, cameraMode: mode };
    this.emit();
  }

  public toggleCameraMode(): CameraMode {
    const next =
      this.snapshot.cameraMode === CameraMode.THIRD_PERSON
        ? CameraMode.FIRST_PERSON
        : CameraMode.THIRD_PERSON;
    this.setCameraMode(next);
    return next;
  }

  public setPointerLocked(locked: boolean): void {
    if (this.snapshot.pointerLocked === locked) return;
    this.snapshot = { ...this.snapshot, pointerLocked: locked };
    this.emit();
  }

  public setWorldRuntimeType(worldRuntimeType: WorldRuntimeType): void {
    if (this.snapshot.worldRuntimeType === worldRuntimeType) return;
    this.snapshot = { ...this.snapshot, worldRuntimeType };
    this.emit();
  }

  public setTerrainDebug(terrainDebug: TerrainDebugHudState | null): void {
    const prev = this.snapshot.terrainDebug;
    if (
      prev === terrainDebug ||
      (prev &&
        terrainDebug &&
        prev.enabled === terrainDebug.enabled &&
        prev.chunkCount === terrainDebug.chunkCount &&
        prev.currentChunkX === terrainDebug.currentChunkX &&
        prev.currentChunkZ === terrainDebug.currentChunkZ &&
        prev.boundsLabel === terrainDebug.boundsLabel &&
        prev.debugLOD === terrainDebug.debugLOD &&
        prev.debugStreaming === terrainDebug.debugStreaming &&
        prev.lodSummary === terrainDebug.lodSummary &&
        prev.streamingSummary === terrainDebug.streamingSummary)
    ) {
      return;
    }
    this.snapshot = { ...this.snapshot, terrainDebug };
    this.emit();
  }

  public setAssetDebug(assetDebug: AssetDebugHudState | null): void {
    const prev = this.snapshot.assetDebug;
    if (prev === null && assetDebug === null) return;
    if (
      prev &&
      assetDebug &&
      prev.enabled === assetDebug.enabled &&
      prev.qualityProfile === assetDebug.qualityProfile &&
      prev.totalRegistered === assetDebug.totalRegistered &&
      prev.loadedCount === assetDebug.loadedCount &&
      prev.loadingCount === assetDebug.loadingCount &&
      prev.failedCount === assetDebug.failedCount &&
      prev.cachedCount === assetDebug.cachedCount &&
      prev.activeModelInstances === assetDebug.activeModelInstances &&
      prev.textureCount === assetDebug.textureCount &&
      prev.memoryMB === assetDebug.memoryMB &&
      prev.entries.length === assetDebug.entries.length &&
      prev.entries.every(
        (e, idx) =>
          e.id === assetDebug.entries[idx].id &&
          e.state === assetDebug.entries[idx].state &&
          e.instances === assetDebug.entries[idx].instances &&
          e.error === assetDebug.entries[idx].error
      )
    ) {
      return;
    }
    this.snapshot = { ...this.snapshot, assetDebug };
    this.emit();
  }

  public setMuted(muted: boolean): void {
    if (this.snapshot.muted === muted) return;
    this.snapshot = { ...this.snapshot, muted };
    this.emit();
  }

  public setInputMode(inputMode: InputMode): void {
    if (this.snapshot.inputMode === inputMode) return;
    this.snapshot = { ...this.snapshot, inputMode };
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.inputMode = inputMode;
    }
    this.emit();
  }

  public setSettingsOpen(isSettingsOpen: boolean): void {
    if (this.snapshot.isSettingsOpen === isSettingsOpen) return;
    this.snapshot = { ...this.snapshot, isSettingsOpen };
    this.emit();
  }

  public setSettings(settings: GameSettings): void {
    this.snapshot = { ...this.snapshot, settings: { ...settings } };
    this.emit();
  }

  public setSubtitle(subtitle: SubtitleHudState | null): void {
    const prev = this.snapshot.subtitle;
    if (prev === null && subtitle === null) return;
    if (
      prev &&
      subtitle &&
      prev.id === subtitle.id &&
      prev.text === subtitle.text &&
      prev.active === subtitle.active
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      subtitle: subtitle ? { ...subtitle } : null,
    };
    this.emit();
  }

  public setChunkCount(chunkCount: number): void {
    if (this.snapshot.chunkCount === chunkCount) return;
    this.snapshot = { ...this.snapshot, chunkCount };
    this.emit();
  }

  public setStreamingTelemetry(
    chunkCount: number,
    streamingChunks: number,
    playerChunk: ChunkCoord
  ): void {
    const prev = this.snapshot;
    if (
      prev.chunkCount === chunkCount &&
      prev.streamingChunks === streamingChunks &&
      prev.playerChunk.x === playerChunk.x &&
      prev.playerChunk.z === playerChunk.z
    ) {
      return;
    }
    this.snapshot = {
      ...prev,
      chunkCount,
      streamingChunks,
      playerChunk: { x: playerChunk.x, z: playerChunk.z },
    };
    this.emit();
  }

  public setSelectedSlot(slotIndex: number): number {
    const len = HOTBAR_BLOCKS.length;
    const normalized = ((slotIndex % len) + len) % len;
    if (this.snapshot.selectedSlot === normalized) return normalized;
    this.snapshot = {
      ...this.snapshot,
      selectedSlot: normalized,
      selectedBlock: HOTBAR_BLOCKS[normalized],
      inventory: {
        ...this.snapshot.inventory,
        selectedSlot: normalized,
      },
    };
    this.emit();
    return normalized;
  }

  public selectBlockType(blockType: VoxelBlockType): number | null {
    const idx = HOTBAR_BLOCKS.indexOf(blockType);
    if (idx === -1) return null;
    return this.setSelectedSlot(idx);
  }

  public setInventoryOpen(isOpen: boolean): void {
    if (this.snapshot.inventory.isOpen === isOpen) return;
    this.snapshot = {
      ...this.snapshot,
      inventory: {
        ...this.snapshot.inventory,
        isOpen,
      },
    };
    this.emit();
  }

  public setInventoryState(next: Omit<InventoryHudState, 'isOpen'>): void {
    this.snapshot = {
      ...this.snapshot,
      selectedSlot: next.selectedSlot,
      inventory: {
        ...next,
        isOpen: this.snapshot.inventory.isOpen,
      },
    };
    this.emit();
  }

  public setSurvivalState(next: SurvivalHudState): void {
    const prev = this.snapshot.survival;
    const roundedHealth = Math.round(next.health);
    const roundedMaxHealth = Math.round(next.maxHealth);
    const roundedOxygen = Math.round(next.oxygen);
    const roundedMaxOxygen = Math.round(next.maxOxygen);

    if (
      prev.health === roundedHealth &&
      prev.maxHealth === roundedMaxHealth &&
      prev.healthPercent === next.healthPercent &&
      prev.isDead === next.isDead &&
      prev.oxygen === roundedOxygen &&
      prev.maxOxygen === roundedMaxOxygen &&
      prev.oxygenPercent === next.oxygenPercent &&
      prev.oxygenWarning === next.oxygenWarning &&
      prev.inSafeZone === next.inSafeZone &&
      prev.safeZoneName === next.safeZoneName &&
      prev.isRefilling === next.isRefilling &&
      prev.nearWorkstation === next.nearWorkstation
    ) {
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      survival: {
        ...next,
        health: roundedHealth,
        maxHealth: roundedMaxHealth,
        oxygen: roundedOxygen,
        maxOxygen: roundedMaxOxygen,
      },
    };
    this.emit();
  }

  public setTargetBlock(target: TargetBlockHudInfo | null): void {
    const prev = this.snapshot.targetBlock;
    if (prev === null && target === null) return;
    if (
      prev &&
      target &&
      prev.blockType === target.blockType &&
      prev.isProtected === target.isProtected &&
      prev.coords.x === target.coords.x &&
      prev.coords.y === target.coords.y &&
      prev.coords.z === target.coords.z &&
      Math.abs(prev.distance - target.distance) < 0.08
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      targetBlock: target
        ? {
            ...target,
            distance: Math.round(target.distance * 10) / 10,
            coords: { ...target.coords },
          }
        : null,
    };
    this.emit();
  }

  public pushActionFeedback(
    text: string,
    kind: ActionFeedbackHud['kind']
  ): void {
    this.feedbackCounter++;
    this.snapshot = {
      ...this.snapshot,
      actionFeedback: { text, kind, id: this.feedbackCounter },
    };
    this.emit();
  }

  public clearActionFeedback(): void {
    if (this.snapshot.actionFeedback === null) return;
    this.snapshot = { ...this.snapshot, actionFeedback: null };
    this.emit();
  }

  public setWebglError(webglError: string | null): void {
    if (this.snapshot.webglError === webglError) return;
    this.snapshot = { ...this.snapshot, webglError };
    this.emit();
  }

  /**
   * Updates integer-rounded player telemetry only when display values change.
   */
  public setPlayerTelemetry(pos: Vec3, grounded: boolean): void {
    const rx = Math.round(pos.x);
    const ry = Math.round(pos.y);
    const rz = Math.round(pos.z);
    const prev = this.snapshot.playerCoords;
    if (
      prev.x === rx &&
      prev.y === ry &&
      prev.z === rz &&
      this.snapshot.grounded === grounded
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      playerCoords: { x: rx, y: ry, z: rz },
      grounded,
    };
    this.emit();
  }

  public setShipPanelOpen(isPanelOpen: boolean): void {
    if (this.snapshot.ship.isPanelOpen === isPanelOpen) return;
    this.snapshot = {
      ...this.snapshot,
      ship: {
        ...this.snapshot.ship,
        isPanelOpen,
      },
    };
    this.emit();
  }

  public setShipState(next: Omit<ShipHudState, 'isPanelOpen'>): void {
    const prev = this.snapshot.ship;
    const systemsSame =
      prev.systems.length === next.systems.length &&
      prev.systems.every(
        (s, i) => s.id === next.systems[i].id && s.status === next.systems[i].status
      );
    if (
      prev.inRange === next.inRange &&
      Math.abs(prev.distance - next.distance) < 0.15 &&
      prev.repairedCount === next.repairedCount &&
      prev.totalCount === next.totalCount &&
      prev.visualState.hullRepaired === next.visualState.hullRepaired &&
      prev.visualState.airlockOpen === next.visualState.airlockOpen &&
      prev.visualState.powerRestored === next.visualState.powerRestored &&
      prev.visualState.lifeSupportActive === next.visualState.lifeSupportActive &&
      systemsSame
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      ship: {
        ...next,
        isPanelOpen: prev.isPanelOpen,
      },
    };
    this.emit();
  }

  public setBaseState(next: BaseHudState): void {
    const prev = this.snapshot.base;
    if (
      prev.buildMode === next.buildMode &&
      prev.selectedStructureId === next.selectedStructureId &&
      prev.rotationQuarterTurns === next.rotationQuarterTurns &&
      prev.canPlacePreview === next.canPlacePreview &&
      prev.previewReason === next.previewReason &&
      prev.structureCount === next.structureCount &&
      prev.power.totalGenerated === next.power.totalGenerated &&
      prev.power.totalConsumed === next.power.totalConsumed &&
      prev.power.totalDemand === next.power.totalDemand &&
      prev.power.netPower === next.power.netPower &&
      prev.power.generatorCount === next.power.generatorCount &&
      prev.power.activeHabitatCount === next.power.activeHabitatCount &&
      prev.power.totalHabitatCount === next.power.totalHabitatCount &&
      (prev.power.activeFuelStationCount ?? 0) ===
        (next.power.activeFuelStationCount ?? 0) &&
      (prev.power.totalFuelStationCount ?? 0) ===
        (next.power.totalFuelStationCount ?? 0)
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      base: {
        ...next,
        power: { ...next.power },
      },
    };
    this.emit();
  }

  public setStorageState(next: StorageHudState): void {
    this.snapshot = {
      ...this.snapshot,
      storage: {
        ...next,
        slots: next.slots.map((s) => ({ ...s })),
      },
    };
    this.emit();
  }

  public setObjectives(next: ObjectiveHudState): void {
    const prev = this.snapshot.objectives;
    if (
      prev.currentStepIndex === next.currentStepIndex &&
      prev.completedCount === next.completedCount &&
      prev.totalCount === next.totalCount &&
      prev.allCompleted === next.allCompleted &&
      prev.currentLabel === next.currentLabel &&
      prev.missionTitle === next.missionTitle &&
      prev.chapterLabel === next.chapterLabel &&
      prev.steps.length === next.steps.length &&
      prev.steps.every(
        (s, i) =>
          s.id === next.steps[i].id &&
          s.label === next.steps[i].label &&
          s.completed === next.steps[i].completed
      )
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      objectives: next,
    };
    this.emit();
  }

  public setInteractionPrompt(next: InteractionPromptHud | null): void {
    const prev = this.snapshot.interactionPrompt;
    if (prev === null && next === null) return;
    if (
      prev &&
      next &&
      prev.kind === next.kind &&
      prev.targetId === next.targetId &&
      prev.label === next.label &&
      Math.abs(prev.distance - next.distance) < 0.15
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      interactionPrompt: next ? { ...next } : null,
    };
    this.emit();
  }

  public setPersistenceState(next: PersistenceHudState): void {
    const prev = this.snapshot.persistence;
    if (
      prev.storageAvailable === next.storageAvailable &&
      prev.status === next.status &&
      prev.hasSave === next.hasSave &&
      prev.lastSavedAt === next.lastSavedAt &&
      prev.isRestoring === next.isRestoring &&
      prev.errorMessage === next.errorMessage &&
      prev.recoveryNotice === next.recoveryNotice &&
      prev.saveSummary?.revision === next.saveSummary?.revision &&
      prev.saveSummary?.seed === next.saveSummary?.seed &&
      prev.saveSummary?.updatedAt === next.saveSummary?.updatedAt &&
      prev.saveSummary?.repairedSystemsCount ===
        next.saveSummary?.repairedSystemsCount &&
      prev.saveSummary?.structureCount === next.saveSummary?.structureCount &&
      prev.saveSummary?.chapterNumber === next.saveSummary?.chapterNumber &&
      prev.saveSummary?.missionTitle === next.saveSummary?.missionTitle
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      persistence: {
        ...next,
        saveSummary: next.saveSummary ? { ...next.saveSummary } : null,
      },
    };
    this.emit();
  }

  public setStoryState(next: StoryHudState): void {
    this.snapshot = {
      ...this.snapshot,
      story: next,
    };
    this.emit();
  }

  public setOutpostState(next: OutpostHudSnapshot): void {
    const prev = this.snapshot.outpost;
    if (
      prev.discovered === next.discovered &&
      prev.enteredStation === next.enteredStation &&
      prev.entranceDoorOpen === next.entranceDoorOpen &&
      prev.labDoorOpen === next.labDoorOpen &&
      prev.commsDoorOpen === next.commsDoorOpen &&
      prev.sectorBDataCoreInserted === next.sectorBDataCoreInserted &&
      prev.sectorBUnlocked === next.sectorBUnlocked &&
      prev.sectorBDoorOpen === next.sectorBDoorOpen &&
      prev.powerPanelInspected === next.powerPanelInspected &&
      prev.auxiliaryPowerRestored === next.auxiliaryPowerRestored &&
      prev.sealedPanelInspected === next.sealedPanelInspected &&
      prev.commsConsoleInspected === next.commsConsoleInspected &&
      prev.recoveredLogCount === next.recoveredLogCount &&
      prev.commsArrayInspected === next.commsArrayInspected &&
      prev.commsArrayRepaired === next.commsArrayRepaired &&
      prev.commsArrayActivated === next.commsArrayActivated &&
      prev.currentRoom === next.currentRoom &&
      Math.abs(prev.distanceToOutpost - next.distanceToOutpost) < 0.25 &&
      Math.abs(prev.bearingDegrees - next.bearingDegrees) < 1.5
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      outpost: {
        ...next,
        recoveredLogIds: [...next.recoveredLogIds],
        anchor: { ...next.anchor },
        commsArrayPosition: { ...next.commsArrayPosition },
      },
    };
    this.emit();
  }

  public setUndergroundState(next: UndergroundHudSnapshot): void {
    const prev = this.snapshot.underground;
    if (
      prev.elevatorPosition === next.elevatorPosition &&
      Math.abs(prev.elevatorY - next.elevatorY) < 0.12 &&
      prev.elevatorMoving === next.elevatorMoving &&
      prev.elevatorTarget === next.elevatorTarget &&
      prev.drillGalleryEntered === next.drillGalleryEntered &&
      prev.complexAccessActivated === next.complexAccessActivated &&
      prev.labPowerRestored === next.labPowerRestored &&
      prev.archivedLogCount === next.archivedLogCount &&
      prev.harvestedCrystalNodeIds.length === next.harvestedCrystalNodeIds.length &&
      prev.navComponentRecovered === next.navComponentRecovered &&
      prev.deepChamberEntered === next.deepChamberEntered &&
      prev.signalReceiverInspected === next.signalReceiverInspected &&
      prev.signalReceiverRepaired === next.signalReceiverRepaired &&
      prev.frequencyAnalyzed === next.frequencyAnalyzed &&
      prev.deepSignalDataRecovered === next.deepSignalDataRecovered &&
      prev.archivePowerRestored === next.archivePowerRestored &&
      prev.navComponentInserted === next.navComponentInserted &&
      prev.lostNavCoreRecovered === next.lostNavCoreRecovered &&
      prev.returnedToSurfaceWithCore === next.returnedToSurfaceWithCore &&
      prev.surfaceDebriefCompleted === next.surfaceDebriefCompleted &&
      prev.currentRoom === next.currentRoom &&
      prev.inUnderground === next.inUnderground &&
      prev.inUnstableIceHazard === next.inUnstableIceHazard &&
      prev.hazardWarningActive === next.hazardWarningActive &&
      prev.elevatorAtTop === next.elevatorAtTop &&
      prev.elevatorAtBottom === next.elevatorAtBottom &&
      Math.abs(prev.hazardGraceRemaining - next.hazardGraceRemaining) < 0.08
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      underground: {
        ...next,
        archivedLogIds: [...next.archivedLogIds],
        harvestedCrystalNodeIds: [...next.harvestedCrystalNodeIds],
      },
    };
    this.emit();
  }

  public setLaunchPrepState(next: LaunchPrepHudSnapshot): void {
    const prev = this.snapshot.launchPrep;
    if (
      prev.flightDiagnosticsRun === next.flightDiagnosticsRun &&
      prev.navCoreVerified === next.navCoreVerified &&
      prev.navArchiveDecoded === next.navArchiveDecoded &&
      prev.earthReturnTrajectoryCalculated ===
        next.earthReturnTrajectoryCalculated &&
      prev.propulsionInspected === next.propulsionInspected &&
      prev.propulsionRepaired === next.propulsionRepaired &&
      prev.propulsionTested === next.propulsionTested &&
      prev.fuelCellsLoaded === next.fuelCellsLoaded &&
      prev.auxPowerLinked === next.auxPowerLinked &&
      prev.fuelReservesReady === next.fuelReservesReady &&
      prev.commsArrayUpgradedForOrbit === next.commsArrayUpgradedForOrbit &&
      prev.orbitalTrajectoryTransmitted === next.orbitalTrajectoryTransmitted &&
      prev.finalSignalReceived === next.finalSignalReceived &&
      prev.launchWindowConfirmed === next.launchWindowConfirmed &&
      prev.launchControlInstalled === next.launchControlInstalled &&
      prev.preLaunchChecklistVerified === next.preLaunchChecklistVerified &&
      prev.finaleSequenceCompleted === next.finaleSequenceCompleted &&
      prev.hasLostNavCoreInInventory === next.hasLostNavCoreInInventory &&
      prev.baseFuelStationTotal === next.baseFuelStationTotal &&
      prev.baseFuelStationActive === next.baseFuelStationActive &&
      prev.baseGridNetPower === next.baseGridNetPower &&
      prev.completedChecklistCount === next.completedChecklistCount &&
      prev.readinessPercent === next.readinessPercent
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      launchPrep: {
        ...next,
        checklist: next.checklist.map((c) => ({ ...c })),
      },
    };
    this.emit();
  }

  public setMapOpen(isOpen: boolean): void {
    if (this.snapshot.map.isOpen === isOpen) return;
    this.snapshot = {
      ...this.snapshot,
      map: {
        ...this.snapshot.map,
        isOpen,
      },
    };
    this.emit();
  }

  public setMapTelemetry(next: Omit<PlanetaryMapHudState, 'isOpen'>): void {
    const prev = this.snapshot.map;
    if (
      !prev.isOpen &&
      prev.baseStructures.length === next.baseStructures.length &&
      Math.abs(prev.playerPos.x - next.playerPos.x) < 1 &&
      Math.abs(prev.playerPos.y - next.playerPos.y) < 1 &&
      Math.abs(prev.playerPos.z - next.playerPos.z) < 1
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      map: {
        ...next,
        isOpen: prev.isOpen,
        playerPos: { ...next.playerPos },
        landingPodPos: { ...next.landingPodPos },
        spacecraftPos: { ...next.spacecraftPos },
        outpostPos: { ...next.outpostPos },
        commsArrayPos: { ...next.commsArrayPos },
        baseStructures: next.baseStructures.map((s) => ({ ...s })),
      },
    };
    this.emit();
  }

  public setActiveOutpostModal(modal: OutpostModalKind | null): void {
    if (this.snapshot.activeOutpostModal === modal) return;
    this.snapshot = {
      ...this.snapshot,
      activeOutpostModal: modal,
    };
    this.emit();
  }

  public setActiveUndergroundModal(modal: UndergroundModalKind | null): void {
    if (this.snapshot.activeUndergroundModal === modal) return;
    this.snapshot = {
      ...this.snapshot,
      activeUndergroundModal: modal,
    };
    this.emit();
  }

  public setSpaceflightState(next: SpaceflightHudSnapshot): void {
    const prev = this.snapshot.spaceflight;
    if (
      prev.inSpaceflight === next.inSpaceflight &&
      prev.phase === next.phase &&
      prev.departureConfirmed === next.departureConfirmed &&
      prev.launchSequenceCompleted === next.launchSequenceCompleted &&
      prev.shipStatusInspected === next.shipStatusInspected &&
      prev.lifeSupportMonitored === next.lifeSupportMonitored &&
      prev.navSystemsChecked === next.navSystemsChecked &&
      prev.coolantRoutingBalanced === next.coolantRoutingBalanced &&
      prev.thrusterTrimCalibrated === next.thrusterTrimCalibrated &&
      prev.engineeringMaintenanceDone === next.engineeringMaintenanceDone &&
      prev.observationWindowVisited === next.observationWindowVisited &&
      prev.anomalousSignalDetected === next.anomalousSignalDetected &&
      prev.commsConsoleInspected === next.commsConsoleInspected &&
      prev.archivedLogsCompared === next.archivedLogsCompared &&
      prev.signalSourceIsolated === next.signalSourceIsolated &&
      prev.signalMysteryResolved === next.signalMysteryResolved &&
      prev.navigationConflictDetected === next.navigationConflictDetected &&
      prev.navigationConflictDiagnosed === next.navigationConflictDiagnosed &&
      prev.courseCorrectionCompleted === next.courseCorrectionCompleted &&
      prev.earthApproachConfirmed === next.earthApproachConfirmed &&
      prev.finalDiagnosticsCompleted === next.finalDiagnosticsCompleted &&
      prev.earthCommsEstablished === next.earthCommsEstablished &&
      prev.earthArrivalCompleted === next.earthArrivalCompleted &&
      prev.campaignCompleted === next.campaignCompleted &&
      prev.canInitiateLaunch === next.canInitiateLaunch &&
      prev.canTriggerEarthArrival === next.canTriggerEarthArrival &&
      prev.nearestStation === next.nearestStation &&
      Math.abs(prev.earthDistanceProgress - next.earthDistanceProgress) < 0.01
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      spaceflight: {
        ...next,
        launchBlockers: [...next.launchBlockers],
      },
    };
    this.emit();
  }

  public setActiveSpaceflightStation(
    station: SpaceflightStationId | null
  ): void {
    if (this.snapshot.activeSpaceflightStation === station) return;
    this.snapshot = {
      ...this.snapshot,
      activeSpaceflightStation: station,
    };
    this.emit();
  }

  public setCampaignEndingOpen(isOpen: boolean): void {
    if (this.snapshot.isCampaignEndingOpen === isOpen) return;
    this.snapshot = {
      ...this.snapshot,
      isCampaignEndingOpen: isOpen,
    };
    this.emit();
  }

  public setOriCompanionOpen(isOpen: boolean): void {
    if (this.snapshot.isOriCompanionOpen === isOpen) return;
    this.snapshot = { ...this.snapshot, isOriCompanionOpen: isOpen };
    this.emit();
  }

  public setResearchDatabaseOpen(isOpen: boolean): void {
    if (this.snapshot.isResearchDatabaseOpen === isOpen) return;
    this.snapshot = { ...this.snapshot, isResearchDatabaseOpen: isOpen };
    this.emit();
  }

  public setStoryCodexOpen(isOpen: boolean): void {
    if (this.snapshot.isStoryCodexOpen === isOpen) return;
    this.snapshot = { ...this.snapshot, isStoryCodexOpen: isOpen };
    this.emit();
  }

  public setCreatureGuideOpen(isOpen: boolean): void {
    if (this.snapshot.isCreatureGuideOpen === isOpen) return;
    this.snapshot = { ...this.snapshot, isCreatureGuideOpen: isOpen };
    this.emit();
  }

  public setMysteryBoardOpen(isOpen: boolean): void {
    if (this.snapshot.isMysteryBoardOpen === isOpen) return;
    this.snapshot = { ...this.snapshot, isMysteryBoardOpen: isOpen };
    this.emit();
  }

  public setMysteryBoardState(state: MysteryBoardHudState): void {
    this.snapshot = { ...this.snapshot, mysteryBoard: state };
    this.emit();
  }

  public setCreatureState(state: SerializedCreatureState): void {
    const prev = this.snapshot.creatureState;
    if (
      prev.ancientEncounterTriggered === state.ancientEncounterTriggered &&
      prev.discoveredSpecies.length === state.discoveredSpecies.length &&
      prev.discoveredSpecies.every((s, idx) => s === state.discoveredSpecies[idx])
    ) {
      let progressSame = true;
      for (const speciesId of Object.keys(state.researchProgress) as Array<keyof typeof state.researchProgress>) {
        const p = prev.researchProgress[speciesId];
        const n = state.researchProgress[speciesId];
        if (!p || !n || p.sighted !== n.sighted || p.scanned !== n.scanned || p.observed !== n.observed || p.observationCount !== n.observationCount) {
          progressSame = false;
          break;
        }
      }
      if (progressSame) return;
    }
    this.snapshot = { ...this.snapshot, creatureState: structuredClone(state) };
    this.emit();
  }

  public setNavigationGuidance(guidance: NavigationGuidance | null): void {
    const prev = this.snapshot.navigationGuidance;
    if (prev === null && guidance === null) return;
    if (
      prev &&
      guidance &&
      prev.targetName === guidance.targetName &&
      prev.distance === guidance.distance &&
      prev.bearingDegrees === guidance.bearingDegrees &&
      prev.cardinalDirection === guidance.cardinalDirection &&
      prev.isSameLayer === guidance.isSameLayer
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      navigationGuidance: guidance ? { ...guidance } : null,
    };
    this.emit();
  }

  public setHybridNavigation(next: HybridNavigationHudState): void {
    const prev = this.snapshot.hybridNavigation;
    const prevSigBucket = Math.round(prev.signal.intensity * 20);
    const nextSigBucket = Math.round(next.signal.intensity * 20);
    const sameGuidance =
      (prev.activeGuidance === null && next.activeGuidance === null) ||
      (prev.activeGuidance !== null &&
        next.activeGuidance !== null &&
        prev.activeGuidance.id === next.activeGuidance.id &&
        prev.activeGuidance.distanceMeters === next.activeGuidance.distanceMeters &&
        prev.activeGuidance.bearingDegrees === next.activeGuidance.bearingDegrees &&
        prev.activeGuidance.relativeAngleDegrees === next.activeGuidance.relativeAngleDegrees &&
        prev.activeGuidance.advisoryText === next.activeGuidance.advisoryText);
    const sameNearby =
      (prev.nearbyLandmark === null && next.nearbyLandmark === null) ||
      (prev.nearbyLandmark !== null &&
        next.nearbyLandmark !== null &&
        prev.nearbyLandmark.id === next.nearbyLandmark.id &&
        prev.nearbyLandmark.state === next.nearbyLandmark.state &&
        prev.nearbyLandmark.distanceMeters === next.nearbyLandmark.distanceMeters &&
        prev.nearbyLandmark.relativeAngleDegrees === next.nearbyLandmark.relativeAngleDegrees);
    const sameHint =
      (prev.lastHint === null && next.lastHint === null) ||
      (prev.lastHint !== null &&
        next.lastHint !== null &&
        prev.lastHint.id === next.lastHint.id &&
        prev.lastHint.cooldownActive === next.lastHint.cooldownActive);
    const sameFilters =
      prev.mapFilters.landmarks === next.mapFilters.landmarks &&
      prev.mapFilters.research_facilities === next.mapFilters.research_facilities &&
      prev.mapFilters.signal_anomalies === next.mapFilters.signal_anomalies &&
      prev.mapFilters.creature_observations === next.mapFilters.creature_observations &&
      prev.mapFilters.survival_resources === next.mapFilters.survival_resources &&
      prev.mapFilters.story_discoveries === next.mapFilters.story_discoveries &&
      prev.mapFilters.player_markers === next.mapFilters.player_markers;

    if (
      prev.mode === next.mode &&
      prev.headingDegrees === next.headingDegrees &&
      prev.activeLayer === next.activeLayer &&
      prev.signal.detected === next.signal.detected &&
      prev.signal.sourceId === next.signal.sourceId &&
      prev.signal.directionalCue === next.signal.directionalCue &&
      prev.signal.canRecordNow === next.signal.canRecordNow &&
      prev.signal.alreadyRecorded === next.signal.alreadyRecorded &&
      prevSigBucket === nextSigBucket &&
      sameGuidance &&
      sameNearby &&
      sameHint &&
      sameFilters &&
      prev.playerMarkerCount === next.playerMarkerCount &&
      prev.recordedSignalCount === next.recordedSignalCount &&
      prev.discoveryCounts.surveyedSectors === next.discoveryCounts.surveyedSectors &&
      prev.discoveryCounts.discoveredLandmarks === next.discoveryCounts.discoveredLandmarks &&
      prev.discoveryCounts.investigatedLandmarks === next.discoveryCounts.investigatedLandmarks
    ) {
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      hybridNavigation: next,
    };
    this.emit();
  }

  public setCampaignState(next: CampaignHudState): void {
    const prev = this.snapshot.campaign;
    const samePrimary =
      prev.currentActId === next.currentActId &&
      prev.currentChapterId === next.currentChapterId &&
      prev.completedChapterCount === next.completedChapterCount &&
      prev.mainObjectivesCompleted === next.mainObjectivesCompleted &&
      prev.mainObjectivesTotal === next.mainObjectivesTotal &&
      prev.unlockedEvidenceCount === next.unlockedEvidenceCount &&
      prev.campaignCompleted === next.campaignCompleted &&
      prev.activePrimaryObjectiveTitle === next.activePrimaryObjectiveTitle &&
      (prev.recentFeedback?.id ?? null) === (next.recentFeedback?.id ?? null);

    const sameObjectives =
      prev.activeObjectives.length === next.activeObjectives.length &&
      prev.activeObjectives.every(
        (o, idx) =>
          o.id === next.activeObjectives[idx].id &&
          o.state === next.activeObjectives[idx].state &&
          o.currentCount === next.activeObjectives[idx].currentCount
      );

    const sameChapters =
      prev.chapters.length === next.chapters.length &&
      prev.chapters.every(
        (c, idx) =>
          c.id === next.chapters[idx].id &&
          c.state === next.chapters[idx].state &&
          c.mainObjectiveCompleted === next.chapters[idx].mainObjectiveCompleted &&
          c.optionalDiscoveryCompleted === next.chapters[idx].optionalDiscoveryCompleted
      );

    if (samePrimary && sameObjectives && sameChapters) {
      return;
    }

    this.snapshot = {
      ...this.snapshot,
      campaign: next,
    };
    this.emit();
  }

  public setActiveTransmission(
    transmission: TransmissionSequenceHud | null
  ): void {
    const prev = this.snapshot.activeTransmission;
    if (prev === null && transmission === null) return;
    if (
      prev &&
      transmission &&
      prev.sequenceKind === transmission.sequenceKind &&
      prev.stepIndex === transmission.stepIndex &&
      prev.text === transmission.text &&
      prev.active === transmission.active
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      activeTransmission: transmission ? { ...transmission } : null,
    };
    this.emit();
  }

  public setCinematicState(next: CinematicHudState): void {
    const prev = this.snapshot.cinematic;
    if (
      prev.active === next.active &&
      prev.isReplay === next.isReplay &&
      prev.sceneId === next.sceneId &&
      prev.showTitleCard === next.showTitleCard &&
      prev.locationStamp === next.locationStamp &&
      prev.captionSpeaker === next.captionSpeaker &&
      prev.captionText === next.captionText &&
      prev.signalAlert === next.signalAlert &&
      prev.warningBanner === next.warningBanner &&
      prev.awakeningStage === next.awakeningStage &&
      prev.cockpitInteractReady === next.cockpitInteractReady &&
      prev.cockpitLookEnabled === next.cockpitLookEnabled &&
      prev.helmetBootLines.length === next.helmetBootLines.length &&
      Math.abs(prev.awakeningBlurPx - next.awakeningBlurPx) < 0.25 &&
      Math.abs(prev.awakeningVignette - next.awakeningVignette) < 0.02 &&
      Math.abs(prev.progress - next.progress) < 0.004 &&
      Math.abs(prev.blackoutOpacity - next.blackoutOpacity) < 0.015
    ) {
      return;
    }
    this.snapshot = {
      ...this.snapshot,
      cinematic: next,
    };
    this.emit();
  }

  private syncBodyState(state: GameState): void {
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.state =
        state === GameState.MENU ? 'title' : state;
      document.body.dataset.gameState = state;
    }
  }
}
