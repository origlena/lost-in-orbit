import * as THREE from 'three';
import { VOICE_CATALOG } from '../audio/VoiceCatalog';
import { VoiceManager } from '../audio/VoiceManager';
import {
  BASE_STRUCTURE_DEFINITIONS,
  MAX_BASE_PLACEMENT_DISTANCE,
  STORAGE_CONTAINER_SLOTS,
} from '../gameplay/base/BaseRegistry';
import {
  BaseWorldQuery,
  getRotatedFootprint,
  normalizeQuarterTurns,
} from '../gameplay/base/BasePlacementSystem';
import { BaseStructureManager } from '../gameplay/base/BaseStructureManager';
import {
  BasePlacementValidation,
  BaseStructureId,
} from '../gameplay/base/BaseTypes';
import { createEmptySlot } from '../gameplay/inventory/InventorySlot';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { EquipmentSlot, ItemId } from '../gameplay/inventory/ItemTypes';
import { LaunchPrepSystem } from '../gameplay/launch/LaunchPrepSystem';
import { OutpostSystem } from '../gameplay/outpost/OutpostSystem';
import { OutpostLogId } from '../gameplay/outpost/OutpostTypes';
import { PersistenceCoordinator } from '../gameplay/persistence/PersistenceCoordinator';
import { evaluateObjectives } from '../gameplay/progression/ObjectiveTracker';
import { ShipInteractionManager } from '../gameplay/ship/ShipInteractionManager';
import { ShipRepairSystem } from '../gameplay/ship/ShipRepairSystem';
import { ShipSystemId } from '../gameplay/ship/ShipTypes';
import { StoryManager } from '../gameplay/story/StoryManager';
import {
  TransmissionSequenceHud,
  TutorialStepId,
} from '../gameplay/story/StoryTypes';
import {
  SurvivalActionOutcome,
  SurvivalCoordinator,
} from '../gameplay/survival/SurvivalCoordinator';
import { UndergroundSystem } from '../gameplay/underground/UndergroundSystem';
import {
  UndergroundInteractableKind,
  UndergroundLogId,
} from '../gameplay/underground/UndergroundTypes';
import {
  createIdleCinematicHudState,
  OpeningCinematic,
} from '../cinematic/OpeningCinematic';
import { SpaceflightCinematic } from '../cinematic/SpaceflightCinematic';
import { SpaceflightSystem } from '../gameplay/spaceflight/SpaceflightSystem';
import { SpaceflightStationId } from '../gameplay/spaceflight/SpaceflightTypes';
import { AssistanceCoordinator } from '../gameplay/assistance/AssistanceCoordinator';
import { SerializedAssistanceState } from '../gameplay/assistance/AssistanceTypes';
import { ExplorationTracker } from '../gameplay/navigation/ExplorationTracker';
import {
  computeNavigationGuidance,
  NavigationGuidance,
} from '../gameplay/navigation/NavigationGuidanceSystem';
import {
  createDefaultNavigationState,
  SerializedNavigationState,
} from '../gameplay/navigation/NavigationTypes';
import { WaypointSystem } from '../gameplay/navigation/WaypointSystem';
import { ResearchDatabase } from '../gameplay/research/ResearchDatabase';
import {
  ResearchScanner,
  ScanResult,
  ScanTargetCandidate,
} from '../gameplay/research/ResearchScanner';
import {
  createDefaultResearchState,
  SerializedResearchState,
} from '../gameplay/research/ResearchTypes';
import {
  createDefaultStoryCodexState,
  SerializedStoryCodexState,
} from '../gameplay/story/StoryCodex';
import { CreatureManager } from '../gameplay/creatures/CreatureManager';
import { getCreatureDefinition } from '../gameplay/creatures/CreatureRegistry';
import { createDefaultCreatureState } from '../gameplay/creatures/CreatureTypes';
import { CreatureRenderer } from '../world/creatures/CreatureRenderer';
import { DEFAULT_TERRAIN_CONFIG } from '../world/WorldGenerator';
import { CameraController } from '../player/CameraController';
import { PlayerController } from '../player/PlayerController';
import { PLAYER_EYE_HEIGHT } from '../player/VoxelPhysics';
import { SkyEnvironment } from '../world/SkyEnvironment';
import { SpaceflightScene } from '../world/SpaceflightScene';
import { VoxelTargetHit } from '../world/VoxelRaycast';
import { BLOCK_REGISTRY } from '../world/VoxelTypes';
import { WorldManager } from '../world/WorldManager';
import { AudioSystem } from './AudioSystem';
import { GameLoop } from './GameLoop';
import { GameStateStore } from './GameStateStore';
import { InputManager } from './InputManager';
import { RenderSystem } from './RenderSystem';
import { SettingsManager } from './SettingsManager';
import { GameSettings } from './SettingsTypes';
import {
  ActionFeedbackHud,
  CameraMode,
  GameState,
  InteractionPromptHud,
  OutpostModalKind,
  UndergroundModalKind,
  Vec3,
} from './types';

// Scratch objects outside the per-frame loop to avoid GC churn
const _camForward = new THREE.Vector3();
const _playerEye = { x: 0, y: 0, z: 0 };
const ALL_ITEM_IDS = Object.values(ItemId);
const BASE_STRUCTURE_ORDER = BASE_STRUCTURE_DEFINITIONS.map((d) => d.id);

/**
 * Top-level game orchestrator decoupling Three.js rendering, physics, dynamic voxel streaming,
 * survival simulation (inventory, crafting, health, oxygen), input, camera, and audio from React.
 */
export class GameEngine {
  public readonly store: GameStateStore;
  public readonly survival: SurvivalCoordinator;
  public readonly shipRepair: ShipRepairSystem;
  public readonly shipInteraction: ShipInteractionManager;
  public readonly base: BaseStructureManager;
  public readonly outpost: OutpostSystem;
  public readonly underground: UndergroundSystem;
  public readonly launchPrep: LaunchPrepSystem;
  public readonly spaceflight: SpaceflightSystem;
  public readonly story: StoryManager;
  public readonly persistence: PersistenceCoordinator;

  public readonly settings: SettingsManager;
  public readonly voice: VoiceManager;

  public assistance: AssistanceCoordinator;
  public navigationState: SerializedNavigationState;
  public waypoints: WaypointSystem;
  public exploration: ExplorationTracker;
  public researchState: SerializedResearchState;
  public researchDatabase: ResearchDatabase;
  public researchScanner: ResearchScanner;
  public storyCodexState: SerializedStoryCodexState;
  public readonly creatureManager: CreatureManager;

  private readonly renderSystem: RenderSystem;
  private readonly sky: SkyEnvironment;
  private readonly world: WorldManager;
  private readonly creatureRenderer: CreatureRenderer;
  private readonly spaceflightScene: SpaceflightScene;
  private readonly player: PlayerController;
  private readonly cameraController: CameraController;
  private readonly openingCinematic: OpeningCinematic;
  private readonly spaceflightCinematic: SpaceflightCinematic;
  private readonly input: InputManager;
  private readonly audio: AudioSystem;
  private readonly loop: GameLoop;

  private readonly unsubscribers: Array<() => void> = [];
  private currentTarget: VoxelTargetHit | null = null;
  private currentPlacementValidation: BasePlacementValidation | null = null;
  private buildMode = false;
  private selectedStructureId: BaseStructureId = BaseStructureId.BASE_FLOOR;
  private buildRotationQuarterTurns = 0;
  private openStorageId: string | null = null;
  private hasMinedOrCraftedComponents = false;
  private cachedItemCounts: Partial<Record<ItemId, number>> = {};
  private lastTrackedSavePos: Vec3 = { x: 0.5, y: 6, z: 1.5 };
  private lastStoryMovePos: Vec3 = { x: 0.5, y: 6, z: 1.5 };
  private lastStoryYaw = 0;
  private lastStoryPitch = 0;
  private lastSpokenOriSeqId = -1;
  private moonResonanceTimer = 18;
  private outpostAmbienceTimer = 7;
  private distantRadioTimer = 8;
  private ch2ApproachSpoken = false;
  private ch2DarkStationSpoken = false;
  private lastUndergroundAtmosphere = false;
  private activeTransmissionToken = 0;
  private cinematicReturnState: 'menu' | 'playing' = 'playing';

  private hudSyncTimer = 0;
  private feedbackTimer = 0;
  private warningBeepTimer = 0;
  private recentMiningTimer = 0;
  private bootTimerId = 0;
  private disposed = false;

  private readonly onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      this.flushOnPageLifecycle('visibility-hidden');
    }
  };
  private readonly onPageHide = () => {
    this.flushOnPageLifecycle('pagehide');
  };

  constructor(container: HTMLElement, store: GameStateStore, autoStart = false) {
    this.store = store;
    this.store.setGameState(GameState.LOADING);
    this.store.setLoading(12, 'Initializing WebGL viewport');

    this.renderSystem = new RenderSystem(container);
    this.settings = new SettingsManager();
    this.audio = new AudioSystem();
    this.voice = new VoiceManager({
      onRadioCue: () => this.audio.playRadioStaticBurst(),
      onOriCue: () => this.audio.playOriChime('info'),
    });

    const initialSettings = this.settings.getSettings();
    this.store.setSettings(initialSettings);
    this.store.setCameraMode(initialSettings.preferredCameraMode);
    this.audio.applySettings(initialSettings);
    this.voice.setMasterVolume(initialSettings.masterVolume);
    this.voice.setVoiceVolume(initialSettings.voiceVolume);
    this.voice.setSubtitlesEnabled(initialSettings.subtitlesEnabled);

    this.store.setLoading(36, 'Generating planetary atmosphere');
    this.sky = new SkyEnvironment(
      this.renderSystem.scene,
      this.renderSystem.enableShadows
    );

    this.store.setLoading(64, 'Streaming alien voxel chunks');
    this.world = new WorldManager(
      this.renderSystem.scene,
      this.renderSystem.getMaxAnisotropy(),
      this.renderSystem.enableShadows
    );
    this.spaceflightScene = new SpaceflightScene(
      this.renderSystem.scene,
      this.renderSystem.enableShadows
    );
    this.spaceflight = new SpaceflightSystem();
    this.store.setStreamingTelemetry(
      this.world.getChunkCount(),
      0,
      this.world.streamer.getCenterChunk()
    );

    this.store.setLoading(78, 'Calibrating life support, ship & base systems');
    this.survival = new SurvivalCoordinator();
    this.survival.registerLandingPodSupport(this.world.getLandingPodPosition());

    this.assistance = new AssistanceCoordinator();
    this.navigationState = createDefaultNavigationState();
    this.waypoints = new WaypointSystem(this.navigationState);
    this.exploration = new ExplorationTracker(this.navigationState);
    this.researchState = createDefaultResearchState();
    this.researchDatabase = new ResearchDatabase(this.researchState);
    this.researchScanner = new ResearchScanner(this.researchDatabase);
    this.storyCodexState = createDefaultStoryCodexState();
    this.creatureRenderer = new CreatureRenderer(this.renderSystem.scene);
    this.creatureManager = new CreatureManager(undefined, {
      onSpeciesSighted: (speciesId) => {
        const def = getCreatureDefinition(speciesId);
        this.audio.playOriChime('info');
        this.showFeedback(
          `Fauna sighted: ${def.commonName} (Press [U] for Field Guide)`,
          'survival'
        );
        this.assistance.addMessage(
          'ORI',
          `Bio-signature detected: ${def.commonName} (${def.scientificName}). Point the Research Scanner [X] within 8m to catalog it.`,
          'RESEARCH',
          8
        );
        this.store.setCreatureState(this.creatureManager.getState());
        this.persistence?.markDirty('creature-sighted');
      },
      onCreatureObserved: (speciesId) => {
        const def = getCreatureDefinition(speciesId);
        this.showFeedback(
          `Field behavior documented: ${def.commonName}`,
          'survival'
        );
        this.store.setCreatureState(this.creatureManager.getState());
        this.persistence?.markDirty('creature-observed');
      },
      onCreatureCallAudio: (speciesId, cueType, pos) => {
        const p = this.player?.state.position;
        const dist = p
          ? Math.hypot(pos.x - p.x, pos.y - p.y, pos.z - p.z)
          : 0;
        this.audio.playCreatureCall(speciesId, cueType, dist);
      },
      onAncientEncounter: () => {
        this.audio.playOriChime('warning');
        this.showFeedback(
          'Colossal subglacial life-form detected in the abyss!',
          'survival'
        );
      },
    });
    this.store.setCreatureState(this.creatureManager.getState());

    this.shipRepair = new ShipRepairSystem(this.survival.safeZones);
    this.shipInteraction = new ShipInteractionManager();
    const shipPos = this.world.getSpacecraftPosition();
    this.shipRepair.registerSpacecraftLocation(shipPos);
    this.shipInteraction.setShipAnchor(shipPos);
    this.world.updateSpacecraftVisualState(this.shipRepair.state.getVisualState());

    this.base = new BaseStructureManager(this.survival.safeZones);

    this.outpost = new OutpostSystem(this.survival.safeZones, {
      onStateChanged: () => {
        this.syncOutpostVisualsAndHud();
      },
      onDoorToggled: (_door, open) => {
        this.audio.playDoorSlide(open);
        this.persistence?.markDirty('outpost-door');
      },
      onAuxiliaryPowerRestored: () => {
        this.audio.playPowerRestore();
        if (this.player) {
          this.survival.update(0, this.player.state.position);
          this.syncSurvivalSnapshot();
        }
        this.story.recordAuxiliaryPowerRestored();
        if (!this.store.getSnapshot().activeTransmission) {
          this.voice.playDialogue('ch2_power_restored_ori');
        }
        this.persistence?.markDirty('outpost-aux-power');
      },
      onCommsArrayRepaired: () => {
        this.audio.playRepair('power');
        this.story.recordCommsArrayRepaired();
        if (!this.store.getSnapshot().activeTransmission) {
          this.voice.playDialogue('ch2_array_repaired_ori');
        }
        this.persistence?.markDirty('outpost-array-repaired');
      },
      onCommsArrayActivated: () => {
        this.audio.playCommsArrayActivate();
        this.story.recordCommsArrayActivated();
        this.persistence?.markDirty('outpost-array-activated');
      },
      onSectorBUnlocked: () => {
        this.audio.playDoorSlide(true);
        this.audio.playArchiveUnlock();
        this.story.recordSectorBUnlocked();
        this.syncOutpostVisualsAndHud();
        this.syncUndergroundVisualsAndHud();
        this.voice.playDialogue('ch3_sector_b_open');
        this.persistence?.markDirty('sector-b-unlocked');
      },
    });
    this.outpost.setAnchor(this.world.getOutpostPosition());
    this.world.updateOutpostVisualState(
      this.outpost.getState(),
      this.outpost.getActiveColliders(),
      this.outpost.getProtectionBounds()
    );

    this.underground = new UndergroundSystem(
      this.survival.safeZones,
      this.outpost,
      {
        onStateChanged: () => {
          this.syncUndergroundVisualsAndHud();
        },
        onElevatorStarted: (target) => {
          this.audio.playElevatorHum(target === 'top');
          this.persistence?.markDirty('elevator-started');
        },
        onElevatorArrived: () => {
          this.syncUndergroundVisualsAndHud();
          this.store.setInteractionPrompt(this.computeInteractionPrompt());
          this.persistence?.markDirty('elevator-arrived');
        },
        onDrillGalleryEntered: () => {
          this.story.recordDrillGalleryEntered();
          if (!this.store.getSnapshot().activeTransmission) {
            this.voice.playDialogue('ch3_drill_gallery_warning');
          }
        },
        onHazardCrackTriggered: () => {
          this.audio.playIceCrackWarning();
          this.showFeedback(
            'WARNING: Unstable ice fracture — move onto east steel catwalk!',
            'error'
          );
        },
        onHazardDamage: (amount) => {
          this.survival.health.applyDamage(amount, 'environmental_hazard');
          this.showFeedback('Sub-glacial ice fracture collapse!', 'error');
        },
        onComplexAccessActivated: () => {
          this.audio.playDoorSlide(true);
          this.story.recordComplexAccessActivated();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('complex-access');
        },
        onLabPowerRestored: () => {
          this.audio.playPowerRestore();
          if (this.player) {
            this.survival.update(0, this.player.state.position);
            this.syncSurvivalSnapshot();
          }
          this.story.recordLabPowerRestored();
          if (!this.store.getSnapshot().activeTransmission) {
            this.voice.playDialogue('ch3_lab_power_online');
          }
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('lab-power');
        },
        onLogArchived: (logId, totalCount) => {
          this.audio.playTerminalBeep();
          this.story.recordUndergroundLogArchived(logId, totalCount);
          this.researchDatabase.unlockEntry('res_helios_log');
          if (!this.storyCodexState.unlockedCodexIds.includes('codex_vance')) {
            this.storyCodexState.unlockedCodexIds.push('codex_vance');
          }
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('underground-log');
        },
        onNavComponentRecovered: () => {
          this.audio.playArchiveUnlock();
          this.story.recordNavComponentRecovered();
          this.syncInventorySnapshot();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('nav-component');
        },
        onDeepChamberEntered: () => {
          this.story.recordDeepChamberEntered();
        },
        onSignalReceiverRepaired: () => {
          this.audio.playRepair('power');
          this.story.recordSignalReceiverRepaired();
          this.syncInventorySnapshot();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('signal-receiver');
        },
        onDeepFrequencyAnalyzed: () => {
          this.audio.playArchiveUnlock();
          this.story.recordDeepFrequencyAnalyzed();
          this.researchDatabase.unlockEntry('res_signal_142');
          if (!this.storyCodexState.unlockedCodexIds.includes('codex_signal_142')) {
            this.storyCodexState.unlockedCodexIds.push('codex_signal_142');
          }
          this.syncInventorySnapshot();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('deep-frequency');
        },
        onArchivePowerRestored: () => {
          this.audio.playPowerRestore();
          this.story.recordArchivePowerRestored();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('archive-power');
        },
        onLostNavCoreRecovered: () => {
          this.audio.playArchiveUnlock();
          this.story.recordLostNavCoreRecovered();
          if (!this.storyCodexState.unlockedCodexIds.includes('codex_nav_core')) {
            this.storyCodexState.unlockedCodexIds.push('codex_nav_core');
          }
          this.voice.playDialogue('ch3_core_recovered_ori');
          this.syncInventorySnapshot();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('lost-nav-core');
        },
        onSurfaceReachedWithCore: () => {
          this.showFeedback(
            'Surface reached — complete ORI debriefing [F]',
            'survival'
          );
        },
        onSurfaceDebriefCompleted: () => {
          this.story.recordSurfaceDebriefCompleted();
          this.syncUndergroundVisualsAndHud();
          this.persistence?.markDirty('surface-debrief');
        },
      }
    );

    this.launchPrep = new LaunchPrepSystem(
      this.shipRepair,
      this.base,
      this.outpost,
      {
        onStateChanged: () => {
          this.world.updateSpacecraftLaunchPrepState(
            this.launchPrep.getVisualState()
          );
          this.syncLaunchPrepSnapshot();
          this.syncSpaceflightSnapshot();
        },
        onFlightDiagnosticsRun: () => {
          this.audio.playTerminalBeep();
          this.story.recordFlightDiagnosticsRun();
          this.persistence?.markDirty('ch4-flight-diagnostics');
        },
        onNavArchiveDecoded: () => {
          this.audio.playNavCoreDecode();
          this.story.recordNavArchiveDecoded();
          this.syncInventorySnapshot();
          this.persistence?.markDirty('ch4-nav-decode');
        },
        onPropulsionRepaired: () => {
          this.audio.playRepair('power');
          this.story.recordPropulsionRepaired();
          this.syncInventorySnapshot();
          this.persistence?.markDirty('ch4-propulsion-repair');
        },
        onPropulsionTested: () => {
          this.audio.playPropulsionTestBurn();
          this.world.triggerSpacecraftEngineTestPulse();
          this.story.recordPropulsionTested();
          if (!this.store.getSnapshot().activeTransmission) {
            this.voice.playDialogue('ch4_propulsion_test_ori');
          }
          this.persistence?.markDirty('ch4-propulsion-test');
        },
        onBaseFuelPowerVerified: () => {
          this.audio.playPowerRestore();
          this.story.recordBaseFuelPowerVerified();
          this.persistence?.markDirty('ch4-fuel-grid');
        },
        onFuelLoaded: (loadedCount) => {
          this.audio.playFuelTransferLatch();
          this.story.recordFuelCellsLoaded(loadedCount);
          this.syncInventorySnapshot();
          this.persistence?.markDirty('ch4-fuel-loaded');
        },
        onOrbitalCommsSynced: () => {
          this.audio.playCommsArrayActivate();
          this.story.recordOrbitalCommsSynced();
          this.persistence?.markDirty('ch4-orbital-comms');
        },
        onLaunchControlInstalled: () => {
          this.audio.playTerminalBeep();
          this.story.recordLaunchControlInstalled();
          this.syncInventorySnapshot();
          this.persistence?.markDirty('ch4-launch-control');
        },
        onChecklistVerified: () => {
          this.audio.playOriChime('success');
          this.story.recordPreLaunchChecklistVerified();
          this.persistence?.markDirty('ch4-checklist');
        },
        onFinaleCompleted: () => {
          this.audio.playPreLaunchSequence();
          this.story.recordCh4FinaleCompleted();
          this.syncSpaceflightSnapshot();
          this.persistence?.markDirty('ch4-finale');
        },
      }
    );
    this.world.updateSpacecraftLaunchPrepState(
      this.launchPrep.getVisualState()
    );

    this.story = new StoryManager({
      onGrantItems: (items) => {
        for (const item of items) {
          this.survival.inventory.addItem(item.itemId, item.quantity);
        }
      },
      onMissionCompleteSound: () => this.audio.playMissionComplete(),
      onOriToneSound: (tone) => this.audio.playOriChime(tone),
      onStateMutated: (reason) => this.persistence?.markDirty(reason),
      onChapter2Transition: () => this.startChapter2IntroSequence(),
      onChapter2FinalTransmission: () =>
        this.startChapter2FinalTransmissionSequence(),
      onChapter3Transition: () => this.startChapter3IntroSequence(),
      onChapter3DeepSignal: () => this.startChapter3DeepSignalSequence(),
      onChapter4Transition: () => this.startChapter4IntroSequence(),
      onChapter4TrajectoryDecoded: () => this.startChapter4TrajectorySequence(),
      onChapter4OrbitalSignal: () => this.startChapter4FinalSignalSequence(),
      onChapter4FinaleReady: () => this.startChapter4FinaleSequence(),
      onChapter5SignalResolved: () => this.startChapter5SignalResolvedSequence(),
      onChapter5CourseRestored: () => this.startChapter5CourseRestoredSequence(),
      onChapter5EarthCommsEstablished: () =>
        this.startChapter5EarthCommsSequence(),
    });

    this.openingCinematic = new OpeningCinematic(
      this.renderSystem.scene,
      this.audio,
      this.voice
    );
    this.spaceflightCinematic = new SpaceflightCinematic(
      this.audio,
      this.voice
    );

    this.unsubscribers.push(
      this.settings.subscribe((nextSettings) => {
        this.store.setSettings(nextSettings);
        this.audio.applySettings(nextSettings);
        this.voice.setMasterVolume(nextSettings.masterVolume);
        this.voice.setVoiceVolume(nextSettings.voiceVolume);
        this.voice.setSubtitlesEnabled(nextSettings.subtitlesEnabled);
        this.input?.setMouseSettings(
          nextSettings.mouseSensitivity,
          nextSettings.invertY
        );
      }),
      this.voice.onSubtitleChange((sub) => {
        this.store.setSubtitle(sub);
      }),
      this.story.onChange((storyHud) => {
        this.store.setStoryState(storyHud);
        this.syncObjectivesSnapshot();
        if (
          storyHud.activeDialogue &&
          storyHud.activeDialogue.sequenceId !== this.lastSpokenOriSeqId &&
          this.store.getSnapshot().gameState === GameState.PLAYING &&
          !this.store.getSnapshot().activeTransmission
        ) {
          this.lastSpokenOriSeqId = storyHud.activeDialogue.sequenceId;
          this.voice.playAdHoc(
            storyHud.activeDialogue.id,
            'ori',
            storyHud.activeDialogue.text,
            storyHud.activeDialogue.remainingSeconds
          );
        }
      }),
      this.survival.bindWorldEvents(this.world.streamer),
      this.world.events.onBlockMined((evt) => {
        this.hasMinedOrCraftedComponents = true;
        this.story.recordBlockMined(evt.blockType);
        this.syncObjectivesSnapshot();
        this.persistence?.markDirty('block-mined');
      }),
      this.world.events.onBlockPlaced(() => {
        this.story.recordBlockPlaced();
        this.persistence?.markDirty('block-placed');
      }),
      this.survival.inventory.events.onChanged(() => {
        this.syncInventorySnapshot();
        this.story.recordInventorySynced(this.cachedItemCounts);
        this.syncLaunchPrepSnapshot();
        this.syncObjectivesSnapshot();
        this.persistence?.markDirty('inventory-changed');
      }),
      this.survival.equipment.onChange(() => {
        this.syncInventorySnapshot();
        this.syncSurvivalSnapshot();
        this.persistence?.markDirty('equipment-changed');
      }),
      this.survival.health.onChange((evt) => {
        if (evt.delta < 0) {
          this.audio.playDamage();
          if (evt.source === 'oxygen_depletion') {
            this.showFeedback('Oxygen depleted — losing suit health!', 'error');
          }
          this.persistence?.markDirty('health-changed', false);
        }
        this.syncSurvivalSnapshot();
      }),
      this.survival.health.onDeath(() => this.handlePlayerDeath()),
      this.shipRepair.onRepairCompleted((sysId, visualState) => {
        this.world.updateSpacecraftVisualState(visualState);
        this.survival.update(0, this.player.state.position);
        this.story.recordShipSystemRepaired(sysId, visualState.repairedCount);
        this.syncShipSnapshot();
        this.syncLaunchPrepSnapshot();
        this.syncSurvivalSnapshot();
        this.syncObjectivesSnapshot();
        this.persistence?.markDirty('ship-repaired');
      }),
      this.base.onChange(() => {
        this.world.syncBaseStructures(
          this.base.getStructures(),
          this.base.getActiveColliders()
        );
        this.survival.update(0, this.player.state.position);
        this.launchPrep.syncBasePowerStatus();
        this.syncBaseSnapshot();
        this.syncLaunchPrepSnapshot();
        this.syncStorageSnapshot();
        this.syncSurvivalSnapshot();
        this.syncObjectivesSnapshot();
        this.persistence?.markDirty('base-changed');
      })
    );

    this.store.setLoading(88, 'Deploying astronaut rig');
    this.player = new PlayerController(
      this.renderSystem.scene,
      this.world,
      this.renderSystem.enableShadows
    );

    this.cameraController = new CameraController(this.renderSystem.getAspect());
    this.renderSystem.scene.add(this.cameraController.camera);
    this.cameraController.setMode(this.store.getSnapshot().cameraMode);
    this.cameraController.setFov(initialSettings.fov);
    this.renderSystem.setVisualQuality(initialSettings.visualQuality);
    this.syncAstronautVisibility();

    this.persistence = this.createPersistenceCoordinator();
    this.unsubscribers.push(
      this.persistence.onStateChange((pState) =>
        this.store.setPersistenceState(pState)
      )
    );

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.onPageHide);
    }

    this.input = new InputManager(this.renderSystem.getDomElement(), {
      getGameState: () => this.store.getSnapshot().gameState,
      isModalOpen: () => this.isAnyModalOpen(),
      isBuildMode: () => this.buildMode,
      isCinematicInteractive: () =>
        this.openingCinematic.isInteractiveCockpitActive(),
      onUserGesture: () => this.audio.unlock(),
      onStartFromMenu: () => this.startGame(),
      onTogglePause: () => this.togglePause(),
      onToggleInventory: () => this.toggleInventory(),
      onToggleJournal: () => this.toggleJournal(),
      onToggleMap: () => this.toggleMap(),
      onToggleOri: () => this.toggleOriCompanion(),
      onToggleResearch: () => this.toggleResearchDatabase(),
      onToggleCodex: () => this.toggleStoryCodex(),
      onToggleCreatureGuide: () => this.toggleCreatureFieldGuide(),
      onScan: () => this.performScan(),
      onSkipCinematic: () => this.skipOpeningCinematic(),
      onCinematicInteract: () => this.activateAwakeningPodControls(),
      onCloseModals: () => this.closeAllModals(),
      onInteract: () => this.interact(),
      onToggleBuildMode: () => this.toggleBuildMode(),
      onRotateBuild: () => this.rotateBuildPreview(),
      onToggleCamera: () => this.toggleCameraMode(),
      onToggleMute: () => this.toggleMute(),
      onPointerLockChange: (locked) => this.store.setPointerLocked(locked),
      onPointerLockError: () =>
        this.showFeedback(
          'Mouse-Look unavailable in this browser context',
          'error'
        ),
      onInputModeChange: (mode) => this.store.setInputMode(mode),
      onMine: () => this.handleMineAction(),
      onPlace: () => this.handlePlaceAction(),
      onPickBlock: () => this.handlePickBlockAction(),
      onSelectSlot: (slot) => this.handleSelectNumberSlot(slot),
      onCycleSlot: (delta) => this.handleCycleWheelSlot(delta),
    });
    this.input.setMouseSettings(
      initialSettings.mouseSensitivity,
      initialSettings.invertY
    );
    this.unsubscribers.push(
      this.store.subscribe(() => {
        this.input.syncModeFromGameState();
      })
    );

    if (typeof window !== 'undefined') {
      (
        window as unknown as {
          __LOST_IN_ORBIT_DEBUG__?: {
            seekCinematic: (seconds: number) => void;
            getCameraMode: () => CameraMode;
            getInputMode: () => string;
            getPlayerYaw: () => number;
            getPlayerPosition: () => Vec3;
            getOutpostAnchor: () => Vec3;
            getUndergroundState: () => ReturnType<UndergroundSystem['getState']>;
            getLaunchPrepState: () => ReturnType<LaunchPrepSystem['getState']>;
            getSpaceflightState: () => ReturnType<SpaceflightSystem['getState']>;
            getStoryState: () => ReturnType<StoryManager['getHudState']>;
            prepareChapter5ReadyState: () => void;
            openSpaceflightStation: (stationId: SpaceflightStationId) => void;
          };
        }
      ).__LOST_IN_ORBIT_DEBUG__ = {
        seekCinematic: (seconds: number) => this.seekCinematicTo(seconds),
        getCameraMode: () => this.cameraController.getMode(),
        getInputMode: () => this.input.getMode(),
        getPlayerYaw: () => this.player.state.yaw,
        getPlayerPosition: () => ({ ...this.player.state.position }),
        getOutpostAnchor: () => this.outpost.getAnchor(),
        getUndergroundState: () => this.underground.getState(),
        getLaunchPrepState: () => this.launchPrep.getState(),
        getSpaceflightState: () => this.spaceflight.getState(),
        getStoryState: () => this.story.getHudState(),
        prepareChapter5ReadyState: () => this.debugPrepareChapter5ReadyState(),
        openSpaceflightStation: (stationId: SpaceflightStationId) =>
          this.openSpaceflightStation(stationId),
      };
    }

    this.renderSystem.onResize((w, h) => {
      this.cameraController.resize(w, h);
      this.renderSystem.render(this.cameraController.camera);
    });
    this.renderSystem.onContextLost((lost) => {
      this.store.setWebglError(
        lost
          ? 'WebGL graphics context was interrupted. Attempting recovery.'
          : null
      );
    });

    this.renderSystem.precompile(this.cameraController.camera);
    this.syncInventorySnapshot();
    this.syncSurvivalSnapshot();
    this.syncShipSnapshot();
    this.syncBaseSnapshot();
    this.syncStorageSnapshot();
    this.syncOutpostVisualsAndHud();
    this.syncUndergroundVisualsAndHud();
    this.syncLaunchPrepSnapshot();
    this.syncSpaceflightSnapshot();
    this.syncMapSnapshot();
    this.store.setStoryState(this.story.getHudState());
    this.syncObjectivesSnapshot();
    this.store.setPlayerTelemetry(
      this.player.state.position,
      this.player.state.grounded
    );

    // Paint initial frame synchronously so the menu viewport is never blank after boot or resize
    this.cameraController.update(
      0.016,
      GameState.MENU,
      this.player.state,
      this.world
    );
    this.sky.update(0, this.cameraController.camera.position);
    this.renderSystem.render(this.cameraController.camera);

    this.loop = new GameLoop(
      this.renderSystem.renderer,
      this.renderSystem.isSoftwareGl,
      (dt) => this.updateFrame(dt)
    );
    this.loop.start();

    this.store.setLoading(94, 'Checking persistent world saves');
    void this.bootstrapPersistence(autoStart);
  }

  private createPersistenceCoordinator(): PersistenceCoordinator {
    return new PersistenceCoordinator(
      {
        getWorldSeed: () => this.world.generator.getSeed(),
        getPlayerPosition: () => ({ ...this.player.state.position }),
        getPlayerOrientation: () => ({
          yaw: this.player.state.yaw,
          pitch: this.player.state.pitch,
          bodyYaw: this.player.state.bodyYaw,
        }),
        getCameraMode: () => this.cameraController.getMode(),
        getHealthState: () => ({
          current: this.survival.health.getCurrentHealth(),
          max: this.survival.health.getMaxHealth(),
        }),
        getOxygenState: () => ({
          current: this.survival.oxygen.getCurrentOxygen(),
          max: this.survival.oxygen.getMaxOxygen(),
        }),
        getEquipmentSnapshot: () => this.survival.equipment.getSnapshot(),
        getHasMinedOrCraftedComponents: () => this.hasMinedOrCraftedComponents,
        getSerializedInventory: () => this.survival.inventory.serialize(),
        getVoxelModifications: () => this.world.modifications.exportRecords(),
        getPortableLights: () => this.world.getPortableLightPositions(),
        getRepairedShipSystems: () => this.shipRepair.state.getRepairedSystems(),
        getSerializedBaseStructures: () =>
          this.base.exportSerializedStructures(),
        getSerializedStorageContainers: () =>
          this.base.exportSerializedStorages(),
        getStoryState: () => this.story.exportState(),
        getOutpostState: () => this.outpost.exportState(),
        getUndergroundState: () => this.underground.exportState(),
        getLaunchPrepState: () => this.launchPrep.exportState(),
        getSpaceflightState: () => this.spaceflight.exportState(),
        getAssistanceState: () => this.assistance.getState(),
        getNavigationState: () => this.navigationState,
        getResearchState: () => this.researchState,
        getStoryCodexState: () => this.storyCodexState,
        getCreatureState: () => this.creatureManager.getState(),
      },
      {
        clearTransientState: () => {
          this.input.clearInputs();
          this.buildMode = false;
          this.selectedStructureId = BaseStructureId.BASE_FLOOR;
          this.buildRotationQuarterTurns = 0;
          this.openStorageId = null;
          this.currentTarget = null;
          this.currentPlacementValidation = null;
          this.cancelActiveTransmission();
          this.store.setInventoryOpen(false);
          this.store.setShipPanelOpen(false);
          this.store.setMapOpen(false);
          this.store.setOriCompanionOpen(false);
          this.store.setResearchDatabaseOpen(false);
          this.store.setStoryCodexOpen(false);
          this.store.setActiveOutpostModal(null);
          this.store.setActiveUndergroundModal(null);
          this.store.setActiveSpaceflightStation(null);
          this.store.setCampaignEndingOpen(false);
          this.store.setTargetBlock(null);
          this.store.setInteractionPrompt(null);
          this.store.clearActionFeedback();
          this.world.setTargetHighlight(null);
          this.world.updatePlacementPreview(null);
        },
        reconstructWorld: (seed, modifications, preloadPoints, portableLights) => {
          this.world.reconstructWorld(
            seed,
            modifications,
            preloadPoints,
            portableLights
          );
          const shipPos = this.world.getSpacecraftPosition();
          this.shipRepair.registerSpacecraftLocation(shipPos);
          this.shipInteraction.setShipAnchor(shipPos);
          this.outpost.setAnchor(this.world.getOutpostPosition());
        },
        isChunkLoaded: (cx, cz) => this.world.streamer.isChunkLoaded(cx, cz),
        isSolidAt: (bx, by, bz) => this.world.isSolidAt(bx, by, bz),
        getSurfaceY: (wx, wz) => this.world.getSurfaceY(wx, wz),
        getStaticColliders: () => this.world.getStaticColliders(),
        restoreBaseStructures: (structures, storages, isChunkLoaded) => {
          this.base.restoreFromSnapshot(structures, storages, isChunkLoaded);
        },
        restoreShipRepairs: (repairedSystems) => {
          const visualState =
            this.shipRepair.restoreRepairedSystems(repairedSystems);
          this.world.updateSpacecraftVisualState(visualState);
        },
        restorePlayerInventory: (inventory) => {
          const ok = this.survival.inventory.deserialize(inventory);
          if (ok) {
            this.store.setSelectedSlot(
              this.survival.inventory.getSelectedHotbarSlot()
            );
          }
          return ok;
        },
        restoreEquipmentAndVitals: ({
          equipment,
          health,
          oxygen,
          playerPosition,
        }) => {
          this.survival.equipment.restoreSnapshot(equipment);
          const stats = this.survival.equipment.computeStats();
          const safeEval = this.survival.safeZones.evaluatePosition(playerPosition);
          this.survival.health.restoreState(health, stats.maxHealth);
          this.survival.oxygen.restoreState(
            oxygen,
            stats.maxOxygen,
            safeEval.inSafeZone
          );
        },
        syncBaseVisualsAndPower: () => {
          this.base.recomputePowerAndSafeZones();
          this.world.syncBaseStructures(
            this.base.getStructures(),
            this.base.getActiveColliders()
          );
          this.launchPrep.syncBasePowerStatus();
        },
        restorePlayerAndCamera: ({
          position,
          yaw,
          pitch,
          bodyYaw,
          cameraMode,
        }) => {
          this.player.restoreState(position, yaw, pitch, bodyYaw, this.world);
          this.store.setCameraMode(cameraMode);
          this.cameraController.setMode(cameraMode);
          this.cameraController.snapToGameplay(this.player.state, this.world);
          this.syncAstronautVisibility();
          this.lastTrackedSavePos = { ...this.player.state.position };
          this.lastStoryMovePos = { ...this.player.state.position };
          this.lastStoryYaw = this.player.state.yaw;
          this.lastStoryPitch = this.player.state.pitch;
        },
        restoreStoryState: (storyState) => {
          this.story.restoreState(storyState);
        },
        restoreOutpostState: (outpostState) => {
          this.outpost.restoreState(outpostState);
          this.ch2ApproachSpoken = outpostState.discovered;
          this.ch2DarkStationSpoken = outpostState.enteredStation;
          this.syncOutpostVisualsAndHud();
        },
        restoreUndergroundState: (undergroundState) => {
          this.underground.restoreState(undergroundState);
          this.syncUndergroundVisualsAndHud();
        },
        restoreLaunchPrepState: (launchPrepState) => {
          this.launchPrep.restoreState(launchPrepState);
          this.world.updateSpacecraftLaunchPrepState(
            this.launchPrep.getVisualState()
          );
        },
        restoreSpaceflightState: (spaceflightState) => {
          this.spaceflight.restoreState(spaceflightState);
          this.applySpaceflightEnvironmentMode(this.spaceflight.isInSpaceflight());
        },
        restoreAssistanceState: (state) => {
          this.assistance = new AssistanceCoordinator(state);
        },
        restoreNavigationState: (state) => {
          this.navigationState = state;
          this.waypoints = new WaypointSystem(this.navigationState);
          this.exploration = new ExplorationTracker(this.navigationState);
        },
        restoreResearchState: (state) => {
          this.researchState = state;
          this.researchDatabase = new ResearchDatabase(this.researchState);
          this.researchScanner = new ResearchScanner(this.researchDatabase);
        },
        restoreStoryCodexState: (state) => {
          this.storyCodexState = state;
        },
        restoreCreatureState: (state) => {
          this.creatureManager.clear();
          this.creatureManager.restoreState(state);
          this.creatureRenderer.update([]);
          this.store.setCreatureState(this.creatureManager.getState());
        },
        syncProgressionAndHud: (hasMinedOrCraftedComponents) => {
          this.hasMinedOrCraftedComponents = hasMinedOrCraftedComponents;
          this.survival.update(0, this.player.state.position);
          this.syncInventorySnapshot();
          this.syncSurvivalSnapshot();
          this.syncShipSnapshot();
          this.syncBaseSnapshot();
          this.syncStorageSnapshot();
          this.syncOutpostVisualsAndHud();
          this.syncUndergroundVisualsAndHud();
          this.syncLaunchPrepSnapshot();
          this.syncSpaceflightSnapshot();
          this.syncMapSnapshot();
          this.store.setStoryState(this.story.getHudState());
          this.syncObjectivesSnapshot();
          this.store.setPlayerTelemetry(
            this.player.state.position,
            this.player.state.grounded
          );
          this.store.setStreamingTelemetry(
            this.world.getChunkCount(),
            0,
            this.world.streamer.getCenterChunk()
          );
          this.store.setInteractionPrompt(this.computeInteractionPrompt());
          this.refreshTargetRaycast();
        },
      },
      () =>
        !this.disposed &&
        this.store.getSnapshot().gameState === GameState.PLAYING &&
        !this.survival.health.isDead()
    );
  }

  private async bootstrapPersistence(autoStart: boolean): Promise<void> {
    const pState = await this.persistence.initialize();
    if (this.disposed) return;

    this.store.setLoading(100, 'Orbital systems ready');

    if (autoStart) {
      if (pState.hasSave) {
        const ok = await this.continueSavedGame(false);
        if (!ok && !this.disposed) {
          await this.startNewWorld(false, DEFAULT_TERRAIN_CONFIG.seed, true);
        }
      } else {
        await this.startNewWorld(false, DEFAULT_TERRAIN_CONFIG.seed, true);
      }
      return;
    }

    this.bootTimerId = window.setTimeout(() => {
      if (
        !this.disposed &&
        this.store.getSnapshot().gameState === GameState.LOADING
      ) {
        this.store.setGameState(GameState.MENU);
      }
    }, 240);
  }

  private flushOnPageLifecycle(reason: string): void {
    if (this.disposed) return;
    const state = this.store.getSnapshot().gameState;
    if (
      (state === GameState.PLAYING || state === GameState.PAUSED) &&
      !this.survival.health.isDead()
    ) {
      void this.persistence.saveNow(reason, false);
    }
  }

  private isAnyModalOpen(): boolean {
    const snap = this.store.getSnapshot();
    return (
      snap.isSettingsOpen ||
      snap.inventory.isOpen ||
      snap.ship.isPanelOpen ||
      snap.storage.isOpen ||
      snap.story.isJournalOpen ||
      snap.story.activeChapterIntro !== null ||
      snap.map.isOpen ||
      snap.isOriCompanionOpen ||
      snap.isResearchDatabaseOpen ||
      snap.isStoryCodexOpen ||
      snap.isCreatureGuideOpen ||
      snap.activeOutpostModal !== null ||
      snap.activeUndergroundModal !== null ||
      snap.activeSpaceflightStation !== null ||
      snap.isCampaignEndingOpen
    );
  }

  public closeAllModals(playSound = true): void {
    if (this.disposed) return;
    if (!this.isAnyModalOpen()) return;
    if (playSound) this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setSettingsOpen(false);
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setOriCompanionOpen(false);
    this.store.setResearchDatabaseOpen(false);
    this.store.setStoryCodexOpen(false);
    this.store.setCreatureGuideOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.store.setActiveSpaceflightStation(null);
    this.store.setCampaignEndingOpen(false);
    this.story.setJournalOpen(false);
    this.story.dismissChapterIntro();
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.refreshTargetRaycast();
  }

  public toggleOriCompanion(): void {
    if (this.disposed) return;
    const current = this.store.getSnapshot().isOriCompanionOpen;
    if (current) {
      this.closeAllModals();
    } else {
      this.closeAllModals(false);
      this.audio.playUiClick();
      this.input.exitPointerLock();
      this.input.clearInputs();
      this.store.setOriCompanionOpen(true);
      this.assistance.clearUnread();
    }
  }

  public toggleResearchDatabase(): void {
    if (this.disposed) return;
    const current = this.store.getSnapshot().isResearchDatabaseOpen;
    if (current) {
      this.closeAllModals();
    } else {
      this.closeAllModals(false);
      this.audio.playUiClick();
      this.input.exitPointerLock();
      this.input.clearInputs();
      this.store.setResearchDatabaseOpen(true);
    }
  }

  public toggleStoryCodex(): void {
    if (this.disposed) return;
    const current = this.store.getSnapshot().isStoryCodexOpen;
    if (current) {
      this.closeAllModals();
    } else {
      this.closeAllModals(false);
      this.audio.playUiClick();
      this.input.exitPointerLock();
      this.input.clearInputs();
      this.store.setStoryCodexOpen(true);
    }
  }

  public toggleCreatureFieldGuide(): void {
    if (this.disposed) return;
    const current = this.store.getSnapshot().isCreatureGuideOpen;
    if (current) {
      this.closeAllModals();
    } else {
      this.closeAllModals(false);
      this.audio.playUiClick();
      this.input.exitPointerLock();
      this.input.clearInputs();
      this.store.setCreatureGuideOpen(true);
    }
  }

  public performScan(): void {
    if (this.disposed || this.isAnyModalOpen()) return;
    const pos = this.player.state.position;
    const cam = this.cameraController.camera;
    cam.getWorldDirection(_camForward);

    let candidate: ScanTargetCandidate | null = null;
    const creatureTarget = this.creatureManager.findCreatureUnderCrosshair(
      pos,
      cam.position,
      _camForward,
      8.5
    );
    if (creatureTarget) {
      candidate = {
        kind: 'creature',
        coords: creatureTarget.position,
        entityId: creatureTarget.id,
        speciesId: creatureTarget.speciesId,
      };
    } else if (this.currentTarget) {
      candidate = {
        kind: 'block',
        coords: this.currentTarget.voxelPos,
        blockType: this.currentTarget.blockType,
      };
    }
    const landingPodPos = this.world.getLandingPodPosition();
    const outpostPos = this.world.getOutpostPosition();
    const spacecraftPos = this.world.getSpacecraftPosition();

    const result = this.researchScanner.scan(
      pos,
      candidate,
      landingPodPos,
      outpostPos,
      spacecraftPos
    );

    if (result.ok) {
      if (candidate?.kind === 'creature' && candidate.speciesId) {
        this.creatureManager.recordScan(candidate.speciesId);
        this.store.setCreatureState(this.creatureManager.getState());
      }
      this.audio.playOriChime('success');
      this.showFeedback(result.message, 'survival');
      if (result.newlyDiscovered) {
        this.assistance.addMessage(
          'ORI',
          `New telemetry cataloged in Research Database: ${result.entry?.title ?? 'Unknown Target'}`,
          'RESEARCH',
          8
        );
      }
      this.persistence?.markDirty('research-scanned');
    } else {
      this.audio.playOriChime('warning');
      this.showFeedback(result.message, 'error');
    }
  }

  public openSettings(): void {
    if (this.disposed) return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.input.exitPointerLock();
    this.input.clearInputs();
    this.store.setSettingsOpen(true);
  }

  public closeSettings(): void {
    if (this.disposed) return;
    if (!this.store.getSnapshot().isSettingsOpen) return;
    this.audio.playUiClick();
    this.store.setSettingsOpen(false);
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    if (this.disposed) return;
    this.audio.unlock();
    const updated = this.settings.updateSettings(partial);
    if (partial.preferredCameraMode) {
      this.store.setCameraMode(updated.preferredCameraMode);
      this.cameraController.setMode(updated.preferredCameraMode);
      this.syncAstronautVisibility();
    }
    if (partial.visualQuality) {
      this.renderSystem.setVisualQuality(updated.visualQuality);
    }
    if (partial.fov !== undefined) {
      this.cameraController.setFov(updated.fov);
    }
  }

  public resetSettingsDefaults(): void {
    if (this.disposed) return;
    this.audio.unlock();
    this.audio.playUiClick();
    const defaults = this.settings.resetDefaults();
    this.store.setCameraMode(defaults.preferredCameraMode);
    this.cameraController.setMode(defaults.preferredCameraMode);
    this.renderSystem.setVisualQuality(defaults.visualQuality);
    this.cameraController.setFov(defaults.fov);
    this.syncAstronautVisibility();
  }

  private applySpaceflightEnvironmentMode(active: boolean): void {
    this.spaceflightScene.setVisible(active);
    this.spaceflightScene.applySpaceflightState(this.spaceflight.getState());
    this.world.setSpaceflightMode(
      active,
      this.spaceflightScene.getCabinColliders()
    );
    this.sky.setSpaceflightAtmosphere(active, this.renderSystem.scene);
    this.survival.safeZones.registerZone({
      id: 'spaceflight-command-deck',
      name: 'Aethelgard-IV Command Deck Life Support',
      center: { x: 0, y: 1, z: -1 },
      radius: 16,
      verticalRange: 8,
      active,
      providesRefill: true,
    });
  }

  private resetAllSimulationForSeed(seed: number): void {
    this.input.clearInputs();
    this.buildMode = false;
    this.selectedStructureId = BaseStructureId.BASE_FLOOR;
    this.buildRotationQuarterTurns = 0;
    this.openStorageId = null;
    this.hasMinedOrCraftedComponents = false;
    this.currentTarget = null;
    this.currentPlacementValidation = null;
    this.ch2ApproachSpoken = false;
    this.ch2DarkStationSpoken = false;
    this.cancelActiveTransmission();
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.store.setActiveSpaceflightStation(null);
    this.store.setCampaignEndingOpen(false);
    this.store.setTargetBlock(null);
    this.store.setInteractionPrompt(null);
    this.store.clearActionFeedback();

    this.spaceflight.reset();
    this.applySpaceflightEnvironmentMode(false);

    this.world.reconstructWorld(seed, [], [{ x: 0.5, y: 6, z: 1.5 }], []);
    const shipPos = this.world.getSpacecraftPosition();
    this.shipRepair.registerSpacecraftLocation(shipPos);
    this.shipInteraction.setShipAnchor(shipPos);
    this.outpost.setAnchor(this.world.getOutpostPosition());
    this.outpost.reset();
    this.underground.reset();
    this.lastUndergroundAtmosphere = false;
    this.sky.setUndergroundAtmosphere(false, this.renderSystem.scene);
    this.syncOutpostVisualsAndHud();
    this.syncUndergroundVisualsAndHud();

    this.shipRepair.reset();
    this.world.updateSpacecraftVisualState(
      this.shipRepair.state.getVisualState()
    );
    this.base.clear();
    this.launchPrep.reset();
    this.world.updateSpacecraftLaunchPrepState(
      this.launchPrep.getVisualState()
    );
    this.world.syncBaseStructures([], []);
    this.world.updatePlacementPreview(null);
    this.world.setTargetHighlight(null);
    this.creatureManager.clear();
    this.creatureManager.restoreState(createDefaultCreatureState());
    this.creatureRenderer.update([]);
    this.store.setCreatureState(this.creatureManager.getState());

    this.player.resetToSpawn(this.world);
    this.lastTrackedSavePos = { ...this.player.state.position };
    this.lastStoryMovePos = { ...this.player.state.position };
    this.lastStoryYaw = this.player.state.yaw;
    this.lastStoryPitch = this.player.state.pitch;
    this.survival.applyStarterLoadout();
    this.survival.update(0, this.player.state.position);
    this.world.updateStreaming(
      this.player.state.position.x,
      this.player.state.position.z
    );
    const preferredCam = this.settings.getSettings().preferredCameraMode;
    this.store.setCameraMode(preferredCam);
    this.cameraController.setMode(preferredCam);
    this.cameraController.snapToGameplay(this.player.state, this.world);
    this.syncAstronautVisibility();
    this.syncInventorySnapshot();
    this.syncSurvivalSnapshot();
    this.syncShipSnapshot();
    this.syncBaseSnapshot();
    this.syncStorageSnapshot();
    this.syncOutpostVisualsAndHud();
    this.syncUndergroundVisualsAndHud();
    this.syncLaunchPrepSnapshot();
    this.syncSpaceflightSnapshot();
    this.syncMapSnapshot();
    this.store.setStoryState(this.story.getHudState());
    this.syncObjectivesSnapshot();
    this.refreshTargetRaycast();
    this.store.setPlayerTelemetry(
      this.player.state.position,
      this.player.state.grounded
    );
    this.store.setStreamingTelemetry(
      this.world.getChunkCount(),
      0,
      this.world.streamer.getCenterChunk()
    );
  }

  public startGame(playSound = true): void {
    if (this.disposed) return;
    const pState = this.persistence.getState();
    if (pState.hasSave) {
      void this.continueSavedGame(playSound);
    } else {
      void this.startNewWorld(playSound, DEFAULT_TERRAIN_CONFIG.seed, false);
    }
  }

  public async continueSavedGame(playSound = true): Promise<boolean> {
    if (this.disposed) return false;
    if (playSound) this.audio.playUiClick();

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.store.setGameState(GameState.LOADING);
    this.store.setLoading(10, 'Loading saved world...');

    const result = await this.persistence.continueSavedWorld(
      (progress, stage) => {
        if (!this.disposed) {
          this.store.setLoading(Math.round(progress * 100), stage);
        }
      }
    );

    if (this.disposed) return false;

    if (!result.ok) {
      this.audio.playError();
      this.store.setGameState(GameState.MENU);
      return false;
    }

    // Never replay a completed opening cinematic when continuing a saved world
    if (!this.story.isCinematicCompleted()) {
      this.startOpeningCinematic(false, 'playing');
      return true;
    }

    const inSpace = this.spaceflight.isInSpaceflight();
    this.applySpaceflightEnvironmentMode(inSpace);
    const isSubglacial =
      !inSpace &&
      this.underground.isPlayerUnderground(this.player.state.position);
    this.lastUndergroundAtmosphere = isSubglacial;
    if (!inSpace) {
      this.sky.setUndergroundAtmosphere(isSubglacial, this.renderSystem.scene);
    }
    this.store.setGameState(GameState.PLAYING);
    this.audio.unlock();
    this.audio.setAmbiencePaused(false);
    this.audio.setAmbienceScene(
      inSpace
        ? 'deep_space'
        : isSubglacial
          ? 'underground_ice'
          : 'alien_moon'
    );
    this.syncAstronautVisibility();
    this.refreshTargetRaycast();
    this.store.setInteractionPrompt(this.computeInteractionPrompt());

    const pState = this.persistence.getState();
    if (pState.recoveryNotice) {
      this.showFeedback(pState.recoveryNotice, 'survival');
    } else if (inSpace) {
      this.showFeedback('Aethelgard-IV command deck restored', 'survival');
    } else {
      this.showFeedback('NOVA-7 expedition restored', 'survival');
    }
    return true;
  }

  public async startNewWorld(
    playSound = true,
    requestedSeed?: number,
    skipCinematic = false
  ): Promise<void> {
    if (this.disposed) return;
    if (playSound) this.audio.playUiClick();

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const hadPriorSave = this.persistence.getState().hasSave;
    const seedToUse =
      requestedSeed !== undefined
        ? requestedSeed
        : hadPriorSave
          ? undefined
          : DEFAULT_TERRAIN_CONFIG.seed;

    this.store.setGameState(GameState.LOADING);
    this.store.setLoading(25, 'Generating NOVA-7 landing sector...');

    await this.persistence.startNewWorld((newSeed) => {
      this.store.setLoading(65, `Sculpting NOVA-7 terrain (Seed ${newSeed})...`);
      this.story.resetForNewCampaign(skipCinematic);
      this.resetAllSimulationForSeed(newSeed);
      this.store.setLoading(95, 'Saving initial world state...');
    }, seedToUse);

    if (this.disposed) return;
    this.store.setLoading(100, 'Orbital approach initialized');

    if (skipCinematic) {
      this.story.markCinematicCompletedAndBeginChapter1(false);
      this.store.setGameState(GameState.PLAYING);
      this.audio.unlock();
      this.audio.setAmbiencePaused(false);
      this.audio.setAmbienceScene('alien_moon');
      this.syncAstronautVisibility();
      this.refreshTargetRaycast();
      this.store.setInteractionPrompt(this.computeInteractionPrompt());
      return;
    }

    this.startOpeningCinematic(false, 'playing');
  }

  private startOpeningCinematic(
    isReplay: boolean,
    returnTo: 'menu' | 'playing'
  ): void {
    this.cinematicReturnState = returnTo;
    this.buildMode = false;
    this.closeAllModals(false);
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.store.setTargetBlock(null);
    this.store.setInteractionPrompt(null);

    const hud = this.openingCinematic.start(isReplay);
    this.store.setCinematicState(hud);
    this.store.setGameState(GameState.CINEMATIC);
    this.syncAstronautVisibility();
  }

  public replayOpeningCinematic(returnTo: 'menu' | 'playing'): void {
    if (this.disposed) return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.startOpeningCinematic(true, returnTo);
  }

  public activateAwakeningPodControls(): void {
    if (this.disposed) return;
    this.audio.unlock();
    if (this.openingCinematic.activatePodExit()) {
      this.input.exitPointerLock();
      this.input.clearInputs();
    }
  }

  public seekCinematicTo(seconds: number): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.CINEMATIC) return;
    if (this.spaceflightCinematic.isActive()) return;
    this.openingCinematic.seekTo(seconds);
    const { hud } = this.openingCinematic.update(
      0,
      this.cameraController.camera,
      this.player.state.position,
      this.world.getLandingPodPosition()
    );
    this.store.setCinematicState(hud);
  }

  public skipOpeningCinematic(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.CINEMATIC) return;
    this.audio.unlock();
    this.audio.playUiClick();
    if (this.spaceflightCinematic.isActive()) {
      this.finishSpaceflightCinematic();
      return;
    }
    this.finishOpeningCinematic();
  }

  private finishSpaceflightCinematic(): void {
    const kind = this.spaceflightCinematic.getKind();
    this.spaceflightCinematic.stop();
    this.store.setCinematicState(createIdleCinematicHudState());
    this.input.clearInputs();
    this.input.exitPointerLock();

    if (kind === 'launch') {
      this.spaceflight.completeLaunchSequence();
      this.story.recordCh5LaunchSequenceCompleted();
      this.applySpaceflightEnvironmentMode(true);
      this.player.restoreState(
        { x: 0, y: 0.02, z: 0.2 },
        0,
        0,
        0,
        this.world
      );
      this.lastTrackedSavePos = { ...this.player.state.position };
      this.lastStoryMovePos = { ...this.player.state.position };
      this.cameraController.snapToGameplay(this.player.state, this.world);
      this.store.setGameState(GameState.PLAYING);
      this.audio.setAmbiencePaused(false);
      this.audio.setAmbienceScene('deep_space');
      this.syncAstronautVisibility();
      this.survival.update(0, this.player.state.position);
      this.syncSurvivalSnapshot();
      this.syncSpaceflightSnapshot();
      this.syncObjectivesSnapshot();
      this.store.setPlayerTelemetry(
        this.player.state.position,
        this.player.state.grounded
      );
      this.store.setInteractionPrompt(this.computeInteractionPrompt());
      this.refreshTargetRaycast();
      void this.persistence.saveNow('ch5-launch-complete', false);
      this.showFeedback(
        'Orbital ascent complete — welcome aboard Aethelgard-IV Command Deck',
        'survival'
      );
      return;
    }

    // kind === 'earth_return'
    this.spaceflight.completeEarthArrival();
    this.story.recordCh5EarthArrivalCompleted();
    this.applySpaceflightEnvironmentMode(true);
    this.store.setGameState(GameState.PLAYING);
    this.audio.setAmbiencePaused(false);
    this.audio.setAmbienceScene('deep_space');
    this.syncAstronautVisibility();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.store.setCampaignEndingOpen(true);
    this.store.setInteractionPrompt(null);
    this.refreshTargetRaycast();
    void this.persistence.saveNow('ch5-campaign-complete', false);
  }

  private finishOpeningCinematic(): void {
    const wasReplay = this.openingCinematic.isReplayRun();
    this.openingCinematic.stopAndCleanup();
    this.store.setCinematicState(createIdleCinematicHudState());
    this.input.clearInputs();
    this.input.exitPointerLock();

    if (this.cinematicReturnState === 'menu') {
      this.audio.setAmbienceScene('none');
      this.player.character.setVisible(true);
      this.store.setGameState(GameState.MENU);
      return;
    }

    // Apply player's preferred camera mode (First-Person by default for immersive post-awakening)
    const preferredCam = this.settings.getSettings().preferredCameraMode;
    this.store.setCameraMode(preferredCam);
    this.cameraController.setMode(preferredCam);
    this.cameraController.snapToGameplay(this.player.state, this.world);
    this.store.setGameState(GameState.PLAYING);
    this.audio.setAmbiencePaused(false);
    this.audio.setAmbienceScene('alien_moon');
    this.syncAstronautVisibility();
    if (!wasReplay) {
      this.story.markCinematicCompletedAndBeginChapter1(true);
    }
    this.syncObjectivesSnapshot();
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
    this.refreshTargetRaycast();
  }

  // --- Story Mode Journal, Dialogue & Tutorial Controls ---

  public toggleJournal(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    if (this.story.isJournalModalOpen()) {
      this.closeJournal();
    } else {
      this.openJournal();
    }
  }

  public openJournal(): void {
    if (this.disposed) return;
    const state = this.store.getSnapshot().gameState;
    if (state !== GameState.PLAYING && state !== GameState.PAUSED) return;
    if (state === GameState.PAUSED) {
      this.store.setGameState(GameState.PLAYING);
    }
    this.audio.playUiClick();
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.story.setJournalOpen(true);
  }

  public closeJournal(): void {
    if (this.disposed || !this.story.isJournalModalOpen()) return;
    this.audio.playUiClick();
    this.input.clearInputs();
    this.story.setJournalOpen(false);
    this.refreshTargetRaycast();
  }

  // --- Chapter 2 & Chapter 3: Planetary Map, Outpost, Sub-Glacial Terminals & Transmissions ---

  public toggleMap(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    if (this.store.getSnapshot().map.isOpen) {
      this.closeMap();
    } else {
      this.openMap();
    }
  }

  public openMap(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    this.audio.playUiClick();
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.syncMapSnapshot();
    this.store.setMapOpen(true);
    this.story.recordPlanetaryMapOpened();
  }

  public closeMap(): void {
    if (this.disposed || !this.store.getSnapshot().map.isOpen) return;
    this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setMapOpen(false);
    this.refreshTargetRaycast();
  }

  public openOutpostModal(kind: OutpostModalKind): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveUndergroundModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.syncOutpostVisualsAndHud();
    this.syncLaunchPrepSnapshot();
    this.syncInventorySnapshot();
    this.store.setActiveOutpostModal(kind);
  }

  public closeOutpostModal(): void {
    if (this.disposed || this.store.getSnapshot().activeOutpostModal === null) {
      return;
    }
    this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setActiveOutpostModal(null);
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
    this.refreshTargetRaycast();
  }

  public openUndergroundModal(kind: UndergroundModalKind): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.syncUndergroundVisualsAndHud();
    this.syncInventorySnapshot();
    this.store.setActiveUndergroundModal(kind);
  }

  public closeUndergroundModal(): void {
    if (
      this.disposed ||
      this.store.getSnapshot().activeUndergroundModal === null
    ) {
      return;
    }
    this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setActiveUndergroundModal(null);
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
    this.refreshTargetRaycast();
  }

  public attemptRestoreOutpostPower(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.outpost.restoreAuxiliaryPower(this.survival.inventory);
    if (res.ok) {
      this.syncInventorySnapshot();
      this.syncSurvivalSnapshot();
      this.syncOutpostVisualsAndHud();
      this.showFeedback(res.message, 'repair');
      return { ok: true, message: res.message };
    }
    this.audio.playError();
    this.showFeedback(res.message, 'error');
    return { ok: false, message: res.message };
  }

  public collectOutpostResearchLog(
    logId: OutpostLogId
  ): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.outpost.collectResearchLog(logId);
    if (!res.ok) {
      this.audio.playError();
      this.showFeedback(res.message, 'error');
      return { ok: false, message: res.message };
    }

    this.audio.playTerminalBeep();
    const totalCount = this.outpost.getState().recoveredLogIds.length;
    this.story.recordResearchLogRecovered(logId, totalCount);
    this.syncOutpostVisualsAndHud();

    if (res.newlyCollected) {
      this.showFeedback(res.message, 'survival');
      if (!this.store.getSnapshot().activeTransmission) {
        if (logId === 'log_ch2_expedition_record') {
          this.voice.playDialogue('ch2_log_1_ori');
        } else if (logId === 'log_ch2_signal_anomaly') {
          this.voice.playDialogue('ch2_log_2_ori');
        } else if (logId === 'log_ch2_final_entry') {
          this.voice.playDialogue('ch2_log_3_astronaut');
        }
      }
      this.persistence?.markDirty('outpost-research-log');
    }
    return { ok: true, message: res.message };
  }

  public attemptRepairCommsArray(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.outpost.repairCommsArray(this.survival.inventory);
    if (res.ok) {
      this.syncInventorySnapshot();
      this.syncOutpostVisualsAndHud();
      this.showFeedback(res.message, 'repair');
      return { ok: true, message: res.message };
    }
    this.audio.playError();
    this.showFeedback(res.message, 'error');
    return { ok: false, message: res.message };
  }

  public activateCommsArrayTransmission(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.outpost.activateCommsArray();
    if (!res.ok) {
      this.audio.playError();
      this.showFeedback(res.message, 'error');
      return { ok: false, message: res.message };
    }
    this.syncOutpostVisualsAndHud();
    if (!res.alreadyActivated) {
      this.store.setActiveOutpostModal(null);
      this.input.clearInputs();
      this.showFeedback(res.message, 'survival');
    }
    return { ok: true, message: res.message };
  }

  // --- Chapter 3: Sector-B & Sub-Glacial Terminal Handlers ---

  public insertSectorBDataCore(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ch2Done = this.story
      .getHudState()
      .chapterCompletedIds.includes('ch2_silent_outpost');
    const res = this.outpost.insertSectorBDataCore(
      this.survival.inventory,
      ch2Done
    );
    if (res.ok) {
      this.audio.playTerminalBeep();
      this.syncInventorySnapshot();
      this.syncOutpostVisualsAndHud();
      this.showFeedback(res.message, 'repair');
      this.persistence?.markDirty('sector-b-core');
      return { ok: true, message: res.message };
    }
    this.audio.playError();
    this.showFeedback(res.message, 'error');
    return { ok: false, message: res.message };
  }

  public decryptSectorBProtocol(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.outpost.decryptSectorBProtocol();
    if (res.ok) {
      this.syncOutpostVisualsAndHud();
      this.syncUndergroundVisualsAndHud();
      this.showFeedback(res.message, 'survival');
      return { ok: true, message: res.message };
    }
    this.audio.playError();
    this.showFeedback(res.message, 'error');
    return { ok: false, message: res.message };
  }

  public toggleSectorBDoor(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.outpost.toggleSectorBDoor();
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    return { ok: res.ok, message: res.message };
  }

  public triggerElevatorRide(
    target?: 'top' | 'bottom'
  ): { ok: boolean; message: string; alreadyCompleted?: boolean } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.triggerElevatorRide(target);
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return {
      ok: res.ok,
      message: res.message,
      alreadyCompleted: res.alreadyCompleted,
    };
  }

  public activateComplexAccess(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.activateComplexAccessTerminal();
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public restoreLabPower(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.restoreLabPower();
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public collectUndergroundLabLog(
    logId: UndergroundLogId
  ): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.collectLabLog(logId);
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public recoverNavComponent(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.recoverNavComponent(this.survival.inventory);
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public repairSignalReceiver(
    method: 'electronics' | 'crystals'
  ): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.repairSignalReceiver(
      this.survival.inventory,
      method
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public analyzeDeepFrequency(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.analyzeDeepFrequency(this.survival.inventory);
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public restoreArchivePower(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.restoreArchivePower();
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public insertNavComponentToArchive(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.insertNavigationComponent(
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    else {
      this.audio.playTerminalBeep();
      this.syncInventorySnapshot();
    }
    return { ok: res.ok, message: res.message };
  }

  public recoverLostNavCore(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.recoverLostNavigationCore(
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public completeSurfaceDebrief(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.underground.completeSurfaceDebrief();
    if (res.ok) {
      this.showFeedback(res.message, 'survival');
      this.startChapter3SurfaceDebriefSequence();
    } else {
      this.audio.playError();
      this.showFeedback(res.message, 'error');
    }
    return { ok: res.ok, message: res.message };
  }

  public skipActiveTransmission(): void {
    if (this.disposed) return;
    if (!this.store.getSnapshot().activeTransmission) return;
    this.audio.playUiClick();
    this.cancelActiveTransmission();
  }

  private cancelActiveTransmission(): void {
    this.activeTransmissionToken++;
    this.voice.stopDialogue();
    this.store.setActiveTransmission(null);
  }

  private startChapter2IntroSequence(): void {
    this.playTransmissionSequence(
      'ch2_intro',
      'INCOMING SIGNAL · 142.8 MHz',
      [
        { lineId: 'ch2_intro_ori_1', showStatic: false },
        { lineId: 'ch2_intro_ori_2', showStatic: false },
        { lineId: 'ch2_intro_astronaut_1', showStatic: false },
        { lineId: 'ch2_intro_ori_3', showStatic: false },
      ]
    );
  }

  private startChapter2FinalTransmissionSequence(): void {
    this.playTransmissionSequence(
      'ch2_final_transmission',
      'OUTPOST-04 ARRAY · EMERGENCY RELAY',
      [
        { lineId: 'ch2_final_ori_1', showStatic: false },
        { lineId: 'ch2_final_ori_2', showStatic: false },
        { lineId: 'ch2_final_radio_mayday', showStatic: true },
        { lineId: 'ch2_final_unknown_warning', showStatic: true },
        { lineId: 'ch2_final_ori_3', showStatic: false },
      ]
    );
  }

  private startChapter3IntroSequence(): void {
    this.playTransmissionSequence(
      'ch3_intro',
      'SUB-GLACIAL DEPTH SCAN · SECTOR-B',
      [
        { lineId: 'ch3_intro_ori_1', showStatic: false },
        { lineId: 'ch3_intro_ori_2', showStatic: false },
      ]
    );
  }

  private startChapter3DeepSignalSequence(): void {
    this.playTransmissionSequence(
      'ch3_deep_signal',
      'DEEP ICE CARRIER · 142.8 MHz',
      [
        { lineId: 'ch3_deep_signal_1', showStatic: false },
        { lineId: 'ch3_deep_signal_2', showStatic: true },
        { lineId: 'ch3_deep_signal_3', showStatic: false },
      ]
    );
  }

  private startChapter3SurfaceDebriefSequence(): void {
    this.playTransmissionSequence(
      'ch3_surface_debrief',
      'ORI ORBITAL DEBRIEF · CHAPTER 3 COMPLETE',
      [
        { lineId: 'ch3_surface_debrief_1', showStatic: false },
        { lineId: 'ch3_surface_debrief_2', showStatic: false },
        { lineId: 'ch3_surface_debrief_3', showStatic: false },
      ]
    );
  }

  private startChapter4IntroSequence(): void {
    this.playTransmissionSequence(
      'ch4_intro',
      'CH 04 · THE LAST HOPE',
      [
        { lineId: 'ch4_intro_ori_1', showStatic: false },
        { lineId: 'ch4_intro_astronaut_1', showStatic: false },
        { lineId: 'ch4_intro_ori_2', showStatic: false },
      ]
    );
  }

  private startChapter4TrajectorySequence(): void {
    this.playTransmissionSequence(
      'ch4_trajectory_decoded',
      'NAVIGATION ARCHIVE · ESCAPE TRAJECTORY',
      [{ lineId: 'ch4_nav_decoded_ori', showStatic: false }]
    );
  }

  private startChapter4FinalSignalSequence(): void {
    this.playTransmissionSequence(
      'ch4_final_signal',
      'OUTPOST-04 ARRAY · 142.8 MHz ECHO',
      [
        { lineId: 'ch4_final_signal_ori_1', showStatic: false },
        { lineId: 'ch4_final_signal_echo', showStatic: true },
        { lineId: 'ch4_final_signal_ori_2', showStatic: false },
      ]
    );
  }

  private startChapter4FinaleSequence(): void {
    this.playTransmissionSequence(
      'ch4_finale_ready',
      'PRE-LAUNCH SEQUENCE · READY FOR DEPARTURE',
      [
        { lineId: 'ch4_finale_ready_ori_1', showStatic: false },
        { lineId: 'ch4_finale_ready_astronaut', showStatic: false },
        { lineId: 'ch4_finale_ready_ori_2', showStatic: false },
      ]
    );
  }

  private startChapter5SignalResolvedSequence(): void {
    this.playTransmissionSequence(
      'ch5_signal_mystery_resolved',
      '142.8 MHz DECODED · HELIOS-FOUR BEACON ORIGIN',
      [
        { lineId: 'ch5_signal_decoded_ori_1', showStatic: false },
        { lineId: 'ch5_signal_decoded_beacon', showStatic: true },
        { lineId: 'ch5_signal_decoded_astronaut', showStatic: false },
        { lineId: 'ch5_signal_decoded_ori_2', showStatic: false },
      ]
    );
  }

  private startChapter5CourseRestoredSequence(): void {
    this.playTransmissionSequence(
      'ch5_course_restored',
      'ASTROGATION LOCKED · EARTH RETURN CORRIDOR',
      [{ lineId: 'ch5_course_restored_ori', showStatic: false }]
    );
  }

  private startChapter5EarthCommsSequence(): void {
    this.playTransmissionSequence(
      'ch5_earth_comms_handshake',
      'EARTH ORBITAL NETWORK · HANDSHAKE CONFIRMED',
      [{ lineId: 'ch5_earth_comms_ori', showStatic: false }]
    );
  }

  private playTransmissionSequence(
    sequenceKind: TransmissionSequenceHud['sequenceKind'],
    title: string,
    steps: ReadonlyArray<{ lineId: string; showStatic: boolean }>
  ): void {
    if (this.disposed || steps.length === 0) return;
    const token = ++this.activeTransmissionToken;

    const runStep = (idx: number) => {
      if (this.disposed || this.activeTransmissionToken !== token) return;
      if (idx >= steps.length) {
        this.store.setActiveTransmission(null);
        return;
      }
      const step = steps[idx];
      const def = VOICE_CATALOG[step.lineId];
      if (!def) {
        runStep(idx + 1);
        return;
      }

      this.store.setActiveTransmission({
        active: true,
        sequenceKind,
        title,
        speaker: def.speaker,
        speakerLabel: def.speakerLabel,
        text: def.text,
        stepIndex: idx,
        totalSteps: steps.length,
        showStatic: step.showStatic,
      });

      this.voice.playDialogue(def, {
        onComplete: () => {
          if (this.disposed || this.activeTransmissionToken !== token) return;
          runStep(idx + 1);
        },
      });
    };

    runStep(0);
  }

  public dismissChapterIntro(): void {
    if (this.disposed) return;
    this.audio.playUiClick();
    this.story.dismissChapterIntro();
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
    this.refreshTargetRaycast();
  }

  public dismissOriDialogue(): void {
    if (this.disposed) return;
    this.story.dismissActiveDialogue();
  }

  public dismissActiveTutorial(): void {
    if (this.disposed) return;
    this.audio.playUiClick();
    this.story.dismissActiveTutorial();
  }

  public acknowledgeOnboardingStep(): void {
    if (this.disposed) return;
    this.audio.playUiClick();
    this.story.acknowledgeOnboardingStep();
  }

  public skipOnboarding(): void {
    if (this.disposed) return;
    this.audio.playUiClick();
    this.story.skipOnboarding();
  }

  public replayTutorial(tutorialId: TutorialStepId): void {
    if (this.disposed) return;
    this.audio.playUiClick();
    this.story.replayTutorial(tutorialId);
    if (this.story.isJournalModalOpen()) {
      this.story.setJournalOpen(false);
    }
    if (this.store.getSnapshot().gameState === GameState.PAUSED) {
      this.resumeGame();
    }
  }

  public async saveGameManual(): Promise<{ ok: boolean; message?: string }> {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.audio.playUiClick();
    const res = await this.persistence.saveNow('manual', true);
    if (res.ok) {
      this.showFeedback('World saved to browser storage', 'survival');
      return { ok: true };
    }
    this.audio.playError();
    return {
      ok: false,
      message: res.errorMessage ?? 'Save failed. Please retry.',
    };
  }

  public dismissPersistenceNotice(): void {
    this.persistence.dismissNotice();
  }

  public pauseGame(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    this.audio.playUiClick();
    this.closeAllModals(false);
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.audio.setAmbiencePaused(true);
    this.voice.pauseDialogue();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.store.setGameState(GameState.PAUSED);
  }

  public resumeGame(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PAUSED) return;
    this.audio.unlock();
    this.audio.playUiClick();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.store.setSettingsOpen(false);
    this.input.clearInputs();
    const inSpace = this.spaceflight.isInSpaceflight();
    this.applySpaceflightEnvironmentMode(inSpace);
    const isSubglacial =
      !inSpace &&
      this.underground.isPlayerUnderground(this.player.state.position);
    this.lastUndergroundAtmosphere = isSubglacial;
    if (!inSpace) {
      this.sky.setUndergroundAtmosphere(isSubglacial, this.renderSystem.scene);
    }
    this.audio.setAmbiencePaused(false);
    this.audio.setAmbienceScene(
      inSpace
        ? 'deep_space'
        : isSubglacial
          ? 'underground_ice'
          : 'alien_moon'
    );
    this.voice.resumeDialogue();
    this.store.setGameState(GameState.PLAYING);
    this.refreshTargetRaycast();
  }

  public togglePause(): void {
    const state = this.store.getSnapshot().gameState;
    if (state === GameState.PLAYING) {
      this.pauseGame();
    } else if (state === GameState.PAUSED) {
      this.resumeGame();
    }
  }

  public toggleInventory(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    const snap = this.store.getSnapshot();
    if (snap.ship.isPanelOpen || snap.storage.isOpen) {
      this.closeAllModals();
      return;
    }
    if (!snap.inventory.isOpen) {
      this.openInventory();
    } else {
      this.closeInventory();
    }
  }

  public openInventory(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    this.audio.playUiClick();
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.survival.update(0, this.player.state.position);
    this.syncSurvivalSnapshot();
    this.syncInventorySnapshot();
    this.store.setInventoryOpen(true);
    this.story.recordInventoryOpened();
  }

  public closeInventory(): void {
    if (this.disposed) return;
    if (!this.store.getSnapshot().inventory.isOpen) return;
    this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setInventoryOpen(false);
    this.refreshTargetRaycast();
  }

  public returnToMenu(): void {
    if (this.disposed) return;
    const prevState = this.store.getSnapshot().gameState;
    this.audio.playUiClick();
    this.cancelActiveTransmission();
    this.voice.stopDialogue();
    this.audio.setAmbienceScene('none');
    this.lastUndergroundAtmosphere = false;
    this.sky.setUndergroundAtmosphere(false, this.renderSystem.scene);
    this.buildMode = false;
    this.closeAllModals(false);
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.currentTarget = null;
    this.currentPlacementValidation = null;
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.store.setTargetBlock(null);
    this.store.setInteractionPrompt(null);
    this.store.clearActionFeedback();
    this.syncBaseSnapshot();

    // Save current world progress BEFORE switching camera/character backdrop to Main Menu
    if (
      (prevState === GameState.PLAYING || prevState === GameState.PAUSED) &&
      !this.survival.health.isDead()
    ) {
      void this.persistence.saveNow('return-to-menu', true).finally(() => {
        if (this.disposed) return;
        this.player.character.setVisible(true);
        this.store.setGameState(GameState.MENU);
      });
      return;
    }

    this.player.character.setVisible(true);
    this.store.setGameState(GameState.MENU);
  }

  /**
   * Emergency Pod Recovery after death: revives astronaut at the Landing Pod with full
   * health & oxygen while preserving all world modifications, repairs, base structures, and cargo.
   */
  public recoverFromDeath(): void {
    if (this.disposed) return;
    this.audio.playConsume();
    this.closeAllModals(false);
    this.input.clearInputs();
    this.player.resetToSpawn(this.world);
    this.lastUndergroundAtmosphere = false;
    this.sky.setUndergroundAtmosphere(false, this.renderSystem.scene);
    this.audio.setAmbienceScene('alien_moon');
    this.survival.recoverPlayerAtPod();
    this.survival.update(0, this.player.state.position);
    this.world.updateStreaming(
      this.player.state.position.x,
      this.player.state.position.z
    );
    this.base.syncLoadedChunks((cx, cz) =>
      this.world.streamer.isChunkLoaded(cx, cz)
    );
    this.cameraController.snapToGameplay(this.player.state, this.world);
    this.syncAstronautVisibility();
    this.syncSurvivalSnapshot();
    this.syncInventorySnapshot();
    this.syncShipSnapshot();
    this.syncBaseSnapshot();
    this.syncUndergroundVisualsAndHud();
    this.refreshTargetRaycast();
    this.store.setGameState(GameState.PLAYING);
    this.persistence.markDirty('death-recovery');
    this.showFeedback('Emergency pod recovery complete', 'survival');
  }

  public toggleCameraMode(): void {
    if (this.disposed) return;
    const next = this.store.toggleCameraMode();
    this.cameraController.setMode(next);
    this.syncAstronautVisibility();
    this.audio.playCameraSwitch();
    this.persistence.markDirty('camera-mode', false);
    if (this.store.getSnapshot().gameState === GameState.PLAYING) {
      this.cameraController.snapToGameplay(this.player.state, this.world);
      this.refreshTargetRaycast();
    }
  }

  public toggleMute(): void {
    if (this.disposed) return;
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.voice.setMuted(muted);
    this.store.setMuted(muted);
  }

  private handleSelectNumberSlot(slotIndex: number): void {
    if (this.buildMode) {
      const targetId = BASE_STRUCTURE_ORDER[slotIndex];
      if (targetId) {
        this.selectBaseStructure(targetId);
      }
      return;
    }
    this.selectHotbarSlot(slotIndex);
  }

  private handleCycleWheelSlot(delta: number): void {
    if (this.buildMode) {
      const idx = BASE_STRUCTURE_ORDER.indexOf(this.selectedStructureId);
      const len = BASE_STRUCTURE_ORDER.length;
      const nextIdx = (((idx < 0 ? 0 : idx) + delta) % len + len) % len;
      this.selectBaseStructure(BASE_STRUCTURE_ORDER[nextIdx]);
      return;
    }
    this.cycleHotbarSlot(delta);
  }

  public selectHotbarSlot(slotIndex: number): void {
    if (this.disposed) return;
    const prev = this.survival.inventory.getSelectedHotbarSlot();
    const next = this.survival.inventory.selectHotbarSlot(slotIndex);
    this.store.setSelectedSlot(next);
    if (prev !== next) {
      this.audio.playBlockSelect();
    }
  }

  public cycleHotbarSlot(delta: number): void {
    const current = this.survival.inventory.getSelectedHotbarSlot();
    this.selectHotbarSlot(current + delta);
  }

  public setTouchMove(right: number, forward: number, sprint: boolean): void {
    if (this.disposed) return;
    this.input.setTouchMove(right, forward, sprint);
  }

  public setTouchJump(held: boolean): void {
    if (this.disposed) return;
    this.input.setTouchJump(held);
  }

  public triggerMine(): void {
    if (this.disposed) return;
    if (
      this.store.getSnapshot().gameState !== GameState.PLAYING ||
      this.isAnyModalOpen()
    ) {
      return;
    }
    this.handleMineAction();
  }

  public triggerUseOrPlace(): void {
    if (this.disposed) return;
    if (
      this.store.getSnapshot().gameState !== GameState.PLAYING ||
      this.isAnyModalOpen()
    ) {
      return;
    }
    this.handlePlaceAction();
  }

  // --- Phase 3: Spacecraft Inspection & Repair ---

  public interact(): void {
    if (this.disposed) return;
    if (
      this.store.getSnapshot().gameState !== GameState.PLAYING ||
      this.isAnyModalOpen()
    ) {
      return;
    }
    const prompt = this.computeInteractionPrompt();
    if (!prompt) {
      this.audio.playError();
      this.showFeedback(
        this.spaceflight.isInSpaceflight()
          ? 'Move closer to a spacecraft deck station to interact'
          : 'Move closer to an interactive terminal, door, spacecraft, or container',
        'error'
      );
      return;
    }
    if (this.spaceflight.isInSpaceflight()) {
      this.openSpaceflightStation(prompt.kind as SpaceflightStationId);
      return;
    }
    if (prompt.kind === 'pod_diagnostic') {
      this.runSuitDiagnostics();
    } else if (prompt.kind === 'storage') {
      this.openStorageContainer(prompt.targetId);
    } else if (prompt.kind === 'ship') {
      this.openShipPanel();
    } else if (prompt.kind.startsWith('outpost_')) {
      this.handleOutpostInteraction(
        prompt.kind as Exclude<
          InteractionPromptHud['kind'],
          | 'ship'
          | 'storage'
          | 'pod_diagnostic'
          | UndergroundInteractableKind
          | SpaceflightStationId
        >
      );
    } else {
      this.handleUndergroundInteraction(
        prompt.kind as UndergroundInteractableKind
      );
    }
  }

  private handleUndergroundInteraction(kind: UndergroundInteractableKind): void {
    switch (kind) {
      case 'underground_elevator_platform':
      case 'underground_elevator_top':
      case 'underground_elevator_bottom': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('elevator_control');
        return;
      }
      case 'underground_complex_access': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('complex_access');
        return;
      }
      case 'underground_lab_power': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('lab_power');
        return;
      }
      case 'underground_log_1': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('log_1');
        return;
      }
      case 'underground_log_2': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('log_2');
        return;
      }
      case 'underground_log_3': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('log_3');
        return;
      }
      case 'underground_crystal_node_1':
      case 'underground_crystal_node_2': {
        const res = this.underground.harvestCrystalNode(
          kind,
          this.survival.inventory
        );
        if (res.ok) {
          this.audio.playMine(true);
          this.syncInventorySnapshot();
          this.syncUndergroundVisualsAndHud();
          this.showFeedback(res.message, 'pick');
          this.store.setInteractionPrompt(this.computeInteractionPrompt());
          this.persistence?.markDirty('harvest-crystal');
        } else {
          this.audio.playError();
          this.showFeedback(res.message, 'error');
        }
        return;
      }
      case 'underground_nav_locker': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('nav_locker');
        return;
      }
      case 'underground_signal_receiver': {
        this.underground.inspectSignalReceiver();
        this.audio.playTerminalBeep();
        this.openUndergroundModal('signal_receiver');
        return;
      }
      case 'underground_frequency_console': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('frequency_console');
        return;
      }
      case 'underground_archive_power': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('archive_power');
        return;
      }
      case 'underground_nav_archive': {
        this.audio.playTerminalBeep();
        this.openUndergroundModal('nav_archive');
        return;
      }
      case 'ori_surface_debrief': {
        this.audio.playOriChime('info');
        this.openUndergroundModal('surface_debrief');
        return;
      }
    }
  }

  private handleOutpostInteraction(
    kind: Exclude<
      InteractionPromptHud['kind'],
      | 'ship'
      | 'storage'
      | 'pod_diagnostic'
      | UndergroundInteractableKind
      | SpaceflightStationId
    >
  ): void {
    switch (kind) {
      case 'outpost_entrance_door': {
        const res = this.outpost.toggleEntranceDoor();
        this.showFeedback(res.message, 'survival');
        this.store.setInteractionPrompt(this.computeInteractionPrompt());
        return;
      }
      case 'outpost_lab_door': {
        const res = this.outpost.toggleInteriorDoor('lab');
        if (!res.ok) this.audio.playError();
        this.showFeedback(res.message, res.ok ? 'survival' : 'error');
        this.store.setInteractionPrompt(this.computeInteractionPrompt());
        return;
      }
      case 'outpost_comms_door': {
        const res = this.outpost.toggleInteriorDoor('comms');
        if (!res.ok) this.audio.playError();
        this.showFeedback(res.message, res.ok ? 'survival' : 'error');
        this.store.setInteractionPrompt(this.computeInteractionPrompt());
        return;
      }
      case 'outpost_power_panel': {
        const res = this.outpost.inspectPowerPanel();
        this.audio.playTerminalBeep();
        if (res.firstInspection) {
          this.story.recordPowerPanelInspected();
          if (!this.store.getSnapshot().activeTransmission) {
            this.voice.playDialogue('ch2_power_failure_ori');
          }
        }
        this.openOutpostModal('power_panel');
        return;
      }
      case 'outpost_aux_power_terminal': {
        this.audio.playTerminalBeep();
        this.openOutpostModal('aux_power');
        return;
      }
      case 'outpost_research_terminal': {
        if (!this.outpost.getState().auxiliaryPowerRestored) {
          this.audio.playError();
          this.showFeedback(
            'Main Research Terminal has no power — restore Auxiliary Power first',
            'error'
          );
          return;
        }
        this.audio.playTerminalBeep();
        this.openOutpostModal('research_terminal');
        return;
      }
      case 'outpost_comms_console': {
        if (!this.outpost.getState().auxiliaryPowerRestored) {
          this.audio.playError();
          this.showFeedback(
            'Communications Console offline — restore Auxiliary Power first',
            'error'
          );
          return;
        }
        this.outpost.inspectCommsConsole();
        this.audio.playTerminalBeep();
        this.openOutpostModal('comms_console');
        return;
      }
      case 'outpost_sealed_panel': {
        this.outpost.inspectSealedPanel();
        this.audio.playTerminalBeep();
        this.openOutpostModal('sealed_panel');
        return;
      }
      case 'outpost_comms_array': {
        const res = this.outpost.inspectCommsArray();
        this.audio.playTerminalBeep();
        if (res.firstInspection) {
          this.story.recordCommsArrayInspected();
        }
        this.openOutpostModal('comms_array');
        return;
      }
    }
  }

  public runSuitDiagnostics(): { ok: boolean } {
    if (this.disposed) return { ok: false };
    const podPos = this.world.getLandingPodPosition();
    const p = this.player.state.position;
    const dist = Math.hypot(p.x - podPos.x, p.z - podPos.z);
    if (dist > 11.0) {
      this.audio.playError();
      this.showFeedback('Return closer to the Landing Pod to run diagnostics', 'error');
      return { ok: false };
    }
    const res = this.story.completeSuitDiagnostics();
    if (!res.alreadyCompleted) {
      this.audio.playOriChime('success');
      this.showFeedback(
        'Suit diagnostics complete — Flight Recorder recovered',
        'survival'
      );
      this.store.setInteractionPrompt(this.computeInteractionPrompt());
      this.syncObjectivesSnapshot();
    }
    return { ok: true };
  }

  public openShipPanel(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    if (!prox.inRange) {
      this.audio.playError();
      this.showFeedback('Move closer to the spacecraft to inspect systems', 'error');
      return;
    }
    this.audio.playUiClick();
    this.store.setInventoryOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.story.recordSpacecraftInspected();
    this.syncShipSnapshot();
    this.syncLaunchPrepSnapshot();
    this.store.setShipPanelOpen(true);
  }

  public closeShipPanel(): void {
    if (this.disposed) return;
    if (!this.store.getSnapshot().ship.isPanelOpen) return;
    this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setShipPanelOpen(false);
    this.refreshTargetRaycast();
  }

  public repairShipSystem(
    systemId: ShipSystemId
  ): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.shipRepair.attemptRepair(
      systemId,
      this.survival.inventory,
      prox.inRange
    );
    if (res.ok) {
      const stage =
        systemId === ShipSystemId.HULL_INTEGRITY
          ? 'hull'
          : systemId === ShipSystemId.POWER_CORE
            ? 'power'
            : 'lifeSupport';
      this.audio.playRepair(stage);
      this.showFeedback(res.message, 'repair');
      return { ok: true, message: res.message };
    }
    this.audio.playError();
    this.showFeedback(res.message, 'error');
    return { ok: false, message: res.message };
  }

  // --- Chapter 4: Pre-Launch Spacecraft Readiness & Outpost Orbital Comms ---

  public runShipFlightDiagnostics(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.runFlightDiagnostics(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public decodeNavigationArchive(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.decodeNavigationArchive(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public overhaulPropulsionSystem(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.repairPropulsion(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public testPropulsionSystem(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.testPropulsion(prox.inRange);
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public verifyBaseFuelPowerGrid(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.launchPrep.verifyBaseFuelPower();
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public loadShipFuelCell(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.loadFuelCell(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public syncOutpostOrbitalComms(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.launchPrep.syncOutpostOrbitalComms();
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public installLaunchControlModule(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.installLaunchControlModule(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public verifyLaunchReadinessChecklist(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.verifyPreLaunchChecklist(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'survival' : 'error');
    if (!res.ok) this.audio.playError();
    return { ok: res.ok, message: res.message };
  }

  public executePreLaunchFinale(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const res = this.launchPrep.executePreLaunchFinale(
      prox.inRange,
      this.survival.inventory
    );
    this.showFeedback(res.message, res.ok ? 'repair' : 'error');
    if (!res.ok) {
      this.audio.playError();
      return { ok: false, message: res.message };
    }
    this.syncSpaceflightSnapshot();
    if (!res.alreadyDone) {
      this.input.clearInputs();
      this.store.setShipPanelOpen(false);
      this.refreshTargetRaycast();
    }
    return { ok: true, message: res.message };
  }

  // --- Chapter 5: The Long Way Home — Launch, Spaceflight Stations & Earth Return ---

  public initiateChapter5Launch(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    if (this.spaceflight.isInSpaceflight()) {
      return {
        ok: true,
        message: 'Aethelgard-IV is already in orbital transit.',
      };
    }

    const storyHud = this.story.getHudState();
    const hasNavCore =
      this.survival.inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1;
    const eligibility = this.spaceflight.evaluateEntryEligibility({
      completedChapterIds: storyHud.chapterCompletedIds,
      launchPrep: this.launchPrep,
      hasNavCoreInInventory: hasNavCore,
    });

    if (!eligibility.eligible) {
      this.audio.playError();
      const msg =
        eligibility.blockers[0] ??
        'Spacecraft pre-launch checklist and Chapter 4 objectives must be completed first.';
      this.showFeedback(msg, 'error');
      return { ok: false, message: msg };
    }

    this.spaceflight.initiateDeparture();
    this.story.recordCh5DepartureConfirmed();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();

    // Close modals and start the Chapter 5 Launch Ascent Cinematic
    this.buildMode = false;
    this.closeAllModals(false);
    this.cancelActiveTransmission();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.store.setTargetBlock(null);
    this.store.setInteractionPrompt(null);

    const hud = this.spaceflightCinematic.start('launch');
    this.store.setCinematicState(hud);
    this.store.setGameState(GameState.CINEMATIC);
    this.syncAstronautVisibility();

    // Persist departure state immediately
    void this.persistence.saveNow('ch5-departure-initiated', false);
    return {
      ok: true,
      message:
        'Main propulsion ignited — ascending from NOVA-7 into Saturn orbital transfer corridor!',
    };
  }

  public openSpaceflightStation(stationId: SpaceflightStationId): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    if (!this.spaceflight.isInSpaceflight()) return;
    this.audio.playTerminalBeep();
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = null;
    this.syncStorageSnapshot();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.syncSpaceflightSnapshot();
    this.store.setActiveSpaceflightStation(stationId);
  }

  public closeSpaceflightStation(): void {
    if (
      this.disposed ||
      this.store.getSnapshot().activeSpaceflightStation === null
    ) {
      return;
    }
    this.audio.playUiClick();
    this.input.clearInputs();
    this.store.setActiveSpaceflightStation(null);
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
  }

  public inspectSpaceflightShipStatus(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.inspectShipStatus();
    this.audio.playTerminalBeep();
    this.story.recordCh5ShipStatusInspected();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-ship-status');
    const msg =
      'Primary Flight Helm verified: hull seal 100%, fusion bus nominal, transfer corridor active.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public monitorSpaceflightLifeSupport(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.monitorLifeSupport();
    this.audio.playTerminalBeep();
    this.story.recordCh5LifeSupportMonitored();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-life-support');
    const msg =
      'Cabin O₂ scrubbers and thermal balance verified at 101.3 kPa — zero oxygen loss.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public checkSpaceflightNavSystems(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.checkNavigationSystems();
    this.audio.playTerminalBeep();
    this.story.recordCh5NavSystemsChecked();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-nav-checked');
    const msg =
      'Astrogation transit check complete: Saturn departure vector aligned with Corridor 04-A.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public balanceSpaceflightCoolant(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.balanceCoolantRouting();
    this.audio.playRepair('power');
    if (this.spaceflight.getState().engineeringMaintenanceDone) {
      this.story.recordCh5EngineeringMaintenanceDone();
    }
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-coolant-balanced');
    const msg =
      'Primary/secondary cryo-coolant manifold equalized at 4.2 bar.';
    this.showFeedback(msg, 'repair');
    return { ok: true, message: msg };
  }

  public calibrateSpaceflightThrusterTrim(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.calibrateThrusterTrim();
    this.audio.playPropulsionTestBurn();
    if (this.spaceflight.getState().engineeringMaintenanceDone) {
      this.story.recordCh5EngineeringMaintenanceDone();
    }
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-thruster-trim');
    const msg =
      'Aft fusion nozzle gimbal trim calibrated to 0.00° — engineering maintenance complete.';
    this.showFeedback(msg, 'repair');
    return { ok: true, message: msg };
  }

  public visitSpaceflightObservationWindow(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.visitObservationWindow();
    this.audio.playOriChime('info');
    this.story.recordCh5ObservationWindowVisited();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-observation-window');
    const msg =
      'Optical lock confirmed: Saturn receding astern; Earth transfer beacon acquired ahead.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public inspectSpaceflightCommsConsole(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.inspectCommsConsole();
    this.audio.playTerminalBeep();
    this.story.recordCh5CommsConsoleInspected();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-comms-inspected');
    const msg =
      'Deep-Space Comms Array online: repeating 142.8 MHz carrier detected in Navigation Core telemetry.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public compareSpaceflightArchivedLogs(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    this.spaceflight.compareArchivedLogs();
    this.audio.playArchiveUnlock();
    this.story.recordCh5ArchivedLogsCompared();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-logs-compared');
    const msg =
      'Waveform correlation 99.94%: carrier matches Helios-Four Emergency Evacuation Beacon on NOVA-7.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public isolateSpaceflightSignalSource(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.isolateSignalSource();
    if (!ok) {
      this.audio.playError();
      const err =
        'Cross-reference the Ch 2–4 Helios-Four archive logs before isolating the carrier phase.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }
    this.audio.playHarmonicPhaseLock();
    this.story.recordCh5SignalSourceIsolated();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-signal-isolated');
    const msg =
      '142.8 MHz carrier decoded: Helios-Four automated quarantine warning refracted by NOVA-7 sub-glacial ice.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public diagnoseSpaceflightNavConflict(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.diagnoseNavigationConflict();
    if (!ok) {
      this.audio.playError();
      const err =
        'Isolate the 142.8 MHz signal source at the Comms Array before diagnosing the trajectory conflict.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }
    this.audio.playTerminalBeep();
    this.story.recordCh5NavigationConflictDiagnosed();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-nav-conflict-diagnosed');
    const msg =
      'Conflict diagnosed: embedded 142.8 MHz recall loop is pulling the guidance vector +14.2° back toward NOVA-7.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public restoreSpaceflightEarthCourse(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.completeCourseCorrection();
    if (!ok) {
      this.audio.playError();
      const err =
        'Diagnose the trajectory vector conflict before executing the harmonic purge.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }
    this.audio.playHarmonicPhaseLock();
    this.story.recordCh5CourseCorrectionCompleted();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-course-restored');
    const msg =
      'Harmonic recall offset purged — live Earth orbital corridor restored (0.00° drift).';
    this.showFeedback(msg, 'repair');
    return { ok: true, message: msg };
  }

  public confirmSpaceflightEarthApproach(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.confirmEarthApproach();
    if (!ok) {
      this.audio.playError();
      const err =
        'Restore the Earth return trajectory at the Astrogation Console first.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }
    this.audio.playOriChime('success');
    this.story.recordCh5EarthApproachConfirmed();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-earth-approach');
    const msg =
      'Earth orbital insertion corridor confirmed — planetary horizon locked ahead.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public runSpaceflightFinalDiagnostics(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.runFinalDiagnostics();
    if (!ok) {
      this.audio.playError();
      const err =
        'Restore the Earth return trajectory before running final pre-entry diagnostics.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }
    this.audio.playTerminalBeep();
    this.story.recordCh5FinalDiagnosticsCompleted();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-final-diagnostics');
    const msg =
      'Final pre-arrival diagnostics passed: thermal shield, RCS braking thrusters, and cabin seals 100%.';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public establishSpaceflightEarthComms(): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.establishEarthComms();
    if (!ok) {
      this.audio.playError();
      const err =
        'Restore the Earth return trajectory before transmitting the Earth orbital handshake.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }
    this.audio.playCommsArrayActivate();
    this.story.recordCh5EarthCommsEstablished();
    this.syncSpaceflightSnapshot();
    this.syncObjectivesSnapshot();
    this.persistence?.markDirty('ch5-earth-comms');
    const msg =
      'Earth Orbital Relay Network handshake confirmed: "Aethelgard-IV, you are cleared for orbital approach."';
    this.showFeedback(msg, 'survival');
    return { ok: true, message: msg };
  }

  public triggerSpaceflightEarthReturnSequence(): {
    ok: boolean;
    message: string;
  } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const ok = this.spaceflight.startEarthReturnCinematic();
    if (!ok) {
      this.audio.playError();
      const err =
        'Confirm Earth Approach, run Final Diagnostics, and establish Earth Comms before initiating orbital arrival.';
      this.showFeedback(err, 'error');
      return { ok: false, message: err };
    }

    this.closeAllModals(false);
    this.cancelActiveTransmission();
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.store.setInteractionPrompt(null);

    const hud = this.spaceflightCinematic.start('earth_return');
    this.store.setCinematicState(hud);
    this.store.setGameState(GameState.CINEMATIC);
    this.syncAstronautVisibility();
    this.syncSpaceflightSnapshot();

    return {
      ok: true,
      message: 'Initiating final Earth orbital arrival sequence...',
    };
  }

  public continueExploringAfterEnding(): void {
    if (this.disposed) return;
    this.audio.playUiClick();
    this.store.setCampaignEndingOpen(false);
    this.input.clearInputs();
    this.syncSpaceflightSnapshot();
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
    void this.persistence.saveNow('ch5-continue-exploring', false);
    this.showFeedback(
      'Campaign Complete — free command deck & journal exploration enabled',
      'survival'
    );
  }

  /**
   * Deterministic test/verification helper preparing all Chapter 1-4 prerequisites
   * so the Chapter 5 launch gate and spaceflight missions can be verified end-to-end.
   */
  public debugPrepareChapter5ReadyState(): void {
    if (this.disposed) return;
    // 1. Repair all 3 primary ship systems
    this.shipRepair.restoreRepairedSystems([
      ShipSystemId.HULL_INTEGRITY,
      ShipSystemId.POWER_CORE,
      ShipSystemId.LIFE_SUPPORT,
    ]);
    this.world.updateSpacecraftVisualState(
      this.shipRepair.state.getVisualState()
    );

    // 2. Ensure LOST_NAVIGATION_CORE is in inventory
    if (
      this.survival.inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) === 0
    ) {
      this.survival.inventory.addItem(ItemId.LOST_NAVIGATION_CORE, 1);
    }

    // 3. Restore Outpost-04 and Underground states
    const outpostState = this.outpost.exportState();
    outpostState.discovered = true;
    outpostState.enteredStation = true;
    outpostState.auxiliaryPowerRestored = true;
    outpostState.commsArrayRepaired = true;
    outpostState.commsArrayActivated = true;
    outpostState.sectorBDataCoreInserted = true;
    outpostState.sectorBDecrypted = true;
    outpostState.sectorBUnlocked = true;
    outpostState.sectorBDoorOpen = true;
    this.outpost.restoreState(outpostState);

    const ugState = this.underground.exportState();
    ugState.labPowerRestored = true;
    ugState.navComponentRecovered = true;
    ugState.signalReceiverRepaired = true;
    ugState.frequencyAnalyzed = true;
    ugState.archivePowerRestored = true;
    ugState.navComponentInserted = true;
    ugState.lostNavCoreRecovered = true;
    ugState.returnedToSurfaceWithCore = true;
    ugState.surfaceDebriefCompleted = true;
    this.underground.restoreState(ugState);

    // 4. Ensure base power grid has a powered Fuel Cell Station (+10W Solar - 4W Fuel Station = +6W net)
    if ((this.base.getPowerState().activeFuelStationCount ?? 0) < 1) {
      const surfaceY = this.world.getSurfaceY(4, -6);
      this.base.restoreFromSnapshot(
        [
          {
            id: 'ch4-prep-solar',
            type: BaseStructureId.SOLAR_GENERATOR,
            origin: { x: 4, y: surfaceY, z: -6 },
            rotationQuarterTurns: 0,
          },
          {
            id: 'ch4-prep-fuel-station',
            type: BaseStructureId.FUEL_CELL_STATION,
            origin: { x: 6, y: surfaceY, z: -6 },
            rotationQuarterTurns: 0,
          },
        ],
        [],
        (cx, cz) => this.world.streamer.isChunkLoaded(cx, cz)
      );
      this.syncBaseSnapshot();
    }

    // 5. Restore LaunchPrepSystem to 100% armed state
    this.launchPrep.restoreState({
      flightDiagnosticsRun: true,
      navCoreVerified: true,
      navArchiveDecoded: true,
      earthReturnTrajectoryCalculated: true,
      trajectoryCorridorLabel: 'EARTH-SOL RETURN CORRIDOR 04-A',
      propulsionInspected: true,
      propulsionRepaired: true,
      propulsionTested: true,
      auxPowerLinked: true,
      fuelCellsLoaded: 2,
      fuelReservesReady: true,
      commsArrayUpgradedForOrbit: true,
      orbitalTrajectoryTransmitted: true,
      finalSignalReceived: true,
      launchWindowConfirmed: true,
      launchControlInstalled: true,
      preLaunchChecklistVerified: true,
      finaleSequenceCompleted: true,
    });
    this.world.updateSpacecraftLaunchPrepState(
      this.launchPrep.getVisualState()
    );

    // 6. Advance StoryManager to Chapter 5 Mission 5.1 with Ch 1-4 completed
    const storyState = this.story.exportState();
    storyState.cinematicCompleted = true;
    storyState.currentChapterId = 'ch5_long_way_home';
    storyState.currentMissionId = 'ch5_m1_departure';
    storyState.chapterCompletedIds = [
      'ch1_alone_on_nova7',
      'ch2_silent_outpost',
      'ch3_beneath_the_ice',
      'ch4_last_hope',
    ];
    storyState.chapterIntroSeenIds = [
      'ch1_alone_on_nova7',
      'ch2_silent_outpost',
      'ch3_beneath_the_ice',
      'ch4_last_hope',
      'ch5_long_way_home',
    ];
    storyState.metrics.lostNavCoreRecovered = true;
    storyState.metrics.surfaceDebriefCompleted = true;
    storyState.metrics.flightDiagnosticsRun = true;
    storyState.metrics.navArchiveDecoded = true;
    storyState.metrics.propulsionRepaired = true;
    storyState.metrics.propulsionTested = true;
    storyState.metrics.baseFuelPowerVerified = true;
    storyState.metrics.fuelCellsLoaded = 4;
    storyState.metrics.orbitalCommsSynced = true;
    storyState.metrics.launchControlInstalled = true;
    storyState.metrics.preLaunchChecklistVerified = true;
    storyState.metrics.finaleSequenceCompleted = true;
    this.story.restoreState(storyState);

    // 6. Position player next to the spacecraft console
    const shipPos = this.world.getSpacecraftPosition();
    this.player.restoreState(
      { x: shipPos.x, y: shipPos.y + 0.2, z: shipPos.z + 3.2 },
      Math.PI,
      0,
      Math.PI,
      this.world
    );

    this.syncInventorySnapshot();
    this.syncShipSnapshot();
    this.syncOutpostVisualsAndHud();
    this.syncUndergroundVisualsAndHud();
    this.syncLaunchPrepSnapshot();
    this.syncSpaceflightSnapshot();
    this.store.setStoryState(this.story.getHudState());
    this.syncObjectivesSnapshot();
    this.store.setInteractionPrompt(this.computeInteractionPrompt());
  }

  // --- Phase 3: Base Construction & Storage ---

  public toggleBuildMode(): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    if (this.spaceflight.isInSpaceflight()) return;
    if (this.isAnyModalOpen()) {
      this.closeAllModals(false);
    }
    this.buildMode = !this.buildMode;
    this.audio.playUiClick();
    if (!this.buildMode) {
      this.currentPlacementValidation = null;
      this.world.updatePlacementPreview(null);
    } else {
      this.world.setTargetHighlight(null);
    }
    this.refreshTargetRaycast();
    this.syncBaseSnapshot();
  }

  public exitBuildMode(): void {
    if (!this.buildMode) return;
    this.toggleBuildMode();
  }

  public selectBaseStructure(structureId: BaseStructureId): void {
    if (this.disposed) return;
    if (this.selectedStructureId === structureId) return;
    this.selectedStructureId = structureId;
    this.audio.playBlockSelect();
    this.refreshPlacementPreview();
    this.syncBaseSnapshot();
  }

  public rotateBuildPreview(): void {
    if (this.disposed || !this.buildMode) return;
    this.buildRotationQuarterTurns = normalizeQuarterTurns(
      this.buildRotationQuarterTurns + 1
    );
    this.audio.playBlockSelect();
    this.refreshPlacementPreview();
    this.syncBaseSnapshot();
  }

  public placeSelectedBaseStructure(): { ok: boolean; message: string } {
    if (this.disposed || !this.buildMode) {
      return { ok: false, message: 'Build Mode is not active' };
    }
    this.refreshPlacementPreview();
    const preview = this.currentPlacementValidation;
    if (!preview) {
      this.audio.playError();
      const msg = 'No valid build target';
      this.showFeedback(msg, 'error');
      return { ok: false, message: msg };
    }

    const res = this.base.placeStructure(
      this.selectedStructureId,
      preview.origin,
      this.buildRotationQuarterTurns,
      this.player.state.position,
      this.survival.inventory,
      this.createBaseWorldQuery()
    );
    if (res.ok) {
      this.audio.playStructurePlace();
      this.showFeedback(res.message, 'place');
      this.story.recordBaseStructureBuilt(
        this.selectedStructureId,
        this.base.getStructureCount()
      );
      this.refreshPlacementPreview();
      this.syncBaseSnapshot();
      return { ok: true, message: res.message };
    }
    this.audio.playError();
    this.showFeedback(res.message, 'error');
    return { ok: false, message: res.message };
  }

  public openStorageContainer(containerId: string): void {
    if (this.disposed) return;
    if (this.store.getSnapshot().gameState !== GameState.PLAYING) return;
    const inv = this.base.getContainerInventory(containerId);
    if (!inv) {
      this.audio.playError();
      this.showFeedback('Storage container unavailable', 'error');
      return;
    }
    this.audio.playUiClick();
    this.store.setInventoryOpen(false);
    this.store.setShipPanelOpen(false);
    this.store.setMapOpen(false);
    this.store.setActiveOutpostModal(null);
    this.store.setActiveUndergroundModal(null);
    this.story.setJournalOpen(false);
    this.openStorageId = containerId;
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.syncInventorySnapshot();
    this.syncStorageSnapshot();
  }

  public closeStorageContainer(): void {
    if (this.disposed || !this.openStorageId) return;
    this.audio.playUiClick();
    this.openStorageId = null;
    this.input.clearInputs();
    this.syncStorageSnapshot();
    this.refreshTargetRaycast();
  }

  public transferPlayerToStorage(playerSlotIndex: number): void {
    if (this.disposed || !this.openStorageId) return;
    const res = this.base.transferPlayerToContainer(
      this.survival.inventory,
      playerSlotIndex,
      this.openStorageId
    );
    if (res.ok) {
      this.audio.playBlockSelect();
      this.syncStorageSnapshot();
    } else if (res.reason) {
      this.audio.playError();
      this.showFeedback(res.reason, 'error');
    }
  }

  public transferStorageToPlayer(containerSlotIndex: number): void {
    if (this.disposed || !this.openStorageId) return;
    const res = this.base.transferContainerToPlayer(
      this.openStorageId,
      containerSlotIndex,
      this.survival.inventory
    );
    if (res.ok) {
      this.audio.playBlockSelect();
      this.syncStorageSnapshot();
    } else if (res.reason) {
      this.audio.playError();
      this.showFeedback(res.reason, 'error');
    }
  }

  public transferInventorySlot(fromIndex: number, toIndex: number): void {
    if (this.disposed) return;
    const res = this.survival.inventory.transferSlot(fromIndex, toIndex);
    if (res.ok) {
      this.audio.playBlockSelect();
    } else if (res.reason) {
      this.audio.playError();
      this.showFeedback(res.reason, 'error');
    }
  }

  public splitInventorySlot(fromIndex: number, targetIndex?: number): void {
    if (this.disposed) return;
    const res = this.survival.inventory.splitSlot(fromIndex, targetIndex);
    if (res.ok) {
      this.audio.playBlockSelect();
    } else if (res.reason) {
      this.audio.playError();
      this.showFeedback(res.reason, 'error');
    }
  }

  public useInventorySlot(slotIndex: number): void {
    if (this.disposed) return;
    const slot = this.survival.inventory.getSlot(slotIndex);
    if (!slot || !slot.itemId) return;
    const def = getItemDefinition(slot.itemId);

    if (def.equipment) {
      this.equipInventorySlot(slotIndex);
      return;
    }

    const outcome = this.survival.useConsumableFromSlot(slotIndex);
    this.applyActionOutcome(outcome);
    this.syncSurvivalSnapshot();
  }

  public equipInventorySlot(slotIndex: number): void {
    if (this.disposed) return;
    const res = this.survival.equipFromInventorySlot(slotIndex);
    if (res.ok && res.equippedItemId) {
      const def = getItemDefinition(res.equippedItemId);
      this.audio.playCraft();
      this.showFeedback(`Equipped ${def.name}`, 'survival');
    } else if (res.reason) {
      this.audio.playError();
      this.showFeedback(res.reason, 'error');
    }
  }

  public unequipSlot(slot: EquipmentSlot): void {
    if (this.disposed) return;
    const res = this.survival.unequipSlot(slot);
    if (res.ok && res.previousItemId) {
      const def = getItemDefinition(res.previousItemId);
      this.audio.playBlockSelect();
      this.showFeedback(`Unequipped ${def.name}`, 'survival');
    } else if (res.reason) {
      this.audio.playError();
      this.showFeedback(res.reason, 'error');
    }
  }

  public craftRecipe(recipeId: string): { ok: boolean; message: string } {
    if (this.disposed) return { ok: false, message: 'Engine unavailable' };
    const res = this.survival.craftRecipe(recipeId, this.player.state.position);
    if (res.ok && res.outputItemId) {
      this.hasMinedOrCraftedComponents = true;
      const def = getItemDefinition(res.outputItemId);
      const msg = `Crafted ${res.outputQuantity ?? 1}× ${def.name}`;
      this.audio.playCraft();
      this.showFeedback(msg, 'craft');
      this.story.recordItemCrafted();
      this.syncObjectivesSnapshot();
      return { ok: true, message: msg };
    }
    const err = res.reason ?? 'Cannot craft recipe';
    this.audio.playError();
    this.showFeedback(err, 'error');
    return { ok: false, message: err };
  }

  private handlePlayerDeath(): void {
    if (this.disposed) return;
    this.audio.playDamage();
    this.buildMode = false;
    this.closeAllModals(false);
    this.input.clearInputs();
    this.input.exitPointerLock();
    this.world.setTargetHighlight(null);
    this.world.updatePlacementPreview(null);
    this.syncBaseSnapshot();
    this.syncSurvivalSnapshot();
    this.store.setGameState(GameState.DEAD);
  }

  private showFeedback(text: string, kind: ActionFeedbackHud['kind']): void {
    this.feedbackTimer = 2.0;
    this.store.pushActionFeedback(text, kind);
  }

  private applyActionOutcome(outcome: SurvivalActionOutcome | null): void {
    if (!outcome) return;
    if (outcome.playSound === 'mine') this.audio.playMine(false);
    else if (outcome.playSound === 'mineCrystal') this.audio.playMine(true);
    else if (outcome.playSound === 'place') this.audio.playPlace();
    else if (outcome.playSound === 'select') this.audio.playBlockSelect();
    else if (outcome.playSound === 'craft') this.audio.playCraft();
    else if (outcome.playSound === 'consume') this.audio.playConsume();
    else if (outcome.playSound === 'error') this.audio.playError();

    if (outcome.deployedLightPos) {
      this.world.deployPortableLight(outcome.deployedLightPos);
      this.persistence.markDirty('portable-light');
    }

    if (outcome.message) {
      this.showFeedback(outcome.message, outcome.kind);
    }
  }

  private handleMineAction(): void {
    if (this.buildMode || this.spaceflight.isInSpaceflight()) {
      return;
    }
    this.cameraController.triggerInteractionReach();
    this.refreshTargetRaycast();
    const outcome = this.survival.mineTargetedBlock(
      this.currentTarget,
      this.player.state.position,
      (target, pos) => this.world.mineTarget(target, pos)
    );
    this.applyActionOutcome(outcome);
    if (outcome?.ok) {
      this.recentMiningTimer = 1.8;
      this.refreshTargetRaycast();
    }
  }

  private handlePlaceAction(): void {
    if (this.spaceflight.isInSpaceflight()) {
      return;
    }
    if (this.buildMode) {
      this.placeSelectedBaseStructure();
      return;
    }
    this.cameraController.triggerInteractionReach();
    this.refreshTargetRaycast();
    const outcome = this.survival.useOrPlaceSelectedHotbar(
      this.currentTarget,
      this.player.state.position,
      (target, blockType, pos) =>
        this.world.placeBlockAtTarget(target, blockType, pos)
    );
    this.applyActionOutcome(outcome);
    if (outcome.ok) {
      this.syncSurvivalSnapshot();
      this.refreshTargetRaycast();
    }
  }

  private handlePickBlockAction(): void {
    if (this.buildMode || this.spaceflight.isInSpaceflight()) return;
    this.refreshTargetRaycast();
    const outcome = this.survival.pickTargetedBlock(this.currentTarget);
    this.applyActionOutcome(outcome);
  }

  private createBaseWorldQuery(): BaseWorldQuery {
    return {
      isChunkLoaded: (cx, cz) => this.world.streamer.isChunkLoaded(cx, cz),
      isSolidVoxel: (wx, wy, wz) => this.world.isSolidAt(wx, wy, wz),
      getProtectedLandmarkColliders: () =>
        this.world.getProtectedLandmarkColliders(),
    };
  }

  private computePlacementOrigin(): Vec3 {
    const def = this.base.registry.getById(this.selectedStructureId);
    const fp = def
      ? getRotatedFootprint(def, this.buildRotationQuarterTurns)
      : { width: 1, height: 1, depth: 1 };

    const cam = this.cameraController.camera;
    cam.getWorldDirection(_camForward);
    _playerEye.x = this.player.state.position.x;
    _playerEye.y = this.player.state.position.y + PLAYER_EYE_HEIGHT;
    _playerEye.z = this.player.state.position.z;

    const hit = this.world.raycastTarget(
      cam.position,
      _camForward,
      _playerEye,
      MAX_BASE_PLACEMENT_DISTANCE
    );

    if (hit) {
      let targetY = hit.placePos.y;
      // If aiming at a tile occupied by a Base Floor, snap non-floor modules cleanly onto its deck
      if (this.selectedStructureId !== BaseStructureId.BASE_FLOOR) {
        const hasFloorAtCell = this.base
          .getStructures()
          .some(
            (s) =>
              s.type === BaseStructureId.BASE_FLOOR &&
              s.origin.x === hit.placePos.x &&
              s.origin.y === hit.placePos.y &&
              s.origin.z === hit.placePos.z
          );
        if (hasFloorAtCell) {
          targetY += 1;
        }
      }
      return {
        x: hit.placePos.x - Math.floor(fp.width / 2),
        y: targetY,
        z: hit.placePos.z - Math.floor(fp.depth / 2),
      };
    }

    // Fallback projection ~3.4m ahead of the player onto the ground surface
    const horizLen = Math.hypot(_camForward.x, _camForward.z) || 1;
    const fx = _camForward.x / horizLen;
    const fz = _camForward.z / horizLen;
    const dist = Math.max(2.6, Math.max(fp.width, fp.depth) * 0.85 + 1.6);
    const wx = Math.floor(this.player.state.position.x + fx * dist);
    const wz = Math.floor(this.player.state.position.z + fz * dist);
    const surfaceY = this.world.getSurfaceY(wx, wz);
    return {
      x: wx - Math.floor(fp.width / 2),
      y: surfaceY,
      z: wz - Math.floor(fp.depth / 2),
    };
  }

  private refreshPlacementPreview(): void {
    if (
      !this.buildMode ||
      this.isAnyModalOpen() ||
      this.store.getSnapshot().gameState !== GameState.PLAYING
    ) {
      this.currentPlacementValidation = null;
      this.world.updatePlacementPreview(null);
      return;
    }
    const origin = this.computePlacementOrigin();
    this.currentPlacementValidation = this.base.placement.validatePlacement(
      this.selectedStructureId,
      origin,
      this.buildRotationQuarterTurns,
      this.player.state.position,
      this.survival.inventory,
      this.createBaseWorldQuery(),
      this.base.getStructures()
    );
    this.world.updatePlacementPreview(this.currentPlacementValidation);
  }

  private computeInteractionPrompt(): InteractionPromptHud | null {
    if (this.isAnyModalOpen()) return null;
    const playerPos = this.player.state.position;

    if (this.spaceflight.isInSpaceflight()) {
      const station = this.spaceflight.getNearestStation(playerPos);
      if (!station) return null;
      return {
        kind: station.id,
        label: station.actionLabel,
        targetId: station.id,
        distance: station.distance,
      };
    }

    // Chapter 1 Mission 1: Landing Pod Suit Diagnostics prompt when inside pod perimeter
    if (!this.story.isSuitDiagnosticCompleted()) {
      const podPos = this.world.getLandingPodPosition();
      const podDist = Math.hypot(playerPos.x - podPos.x, playerPos.z - podPos.z);
      if (podDist <= 10.8) {
        return {
          kind: 'pod_diagnostic',
          label: 'Initialize Suit Diagnostics',
          targetId: 'landing-pod',
          distance: podDist,
        };
      }
    }

    const nearestStorage = this.base.findNearestStorageContainer(playerPos);
    const shipProx = this.shipInteraction.evaluateProximity(playerPos);
    const outpostTarget = this.outpost.getNearestInteractable(playerPos);
    const undergroundTarget = this.underground.getNearestInteractable(playerPos);

    let best: InteractionPromptHud | null = null;

    if (nearestStorage) {
      best = {
        kind: 'storage',
        label: 'Open Storage Container',
        targetId: nearestStorage.structure.id,
        distance: nearestStorage.distance,
      };
    }

    if (shipProx.inRange && (!best || shipProx.distance < best.distance)) {
      const done = this.shipRepair.state.isFullyRepaired();
      best = {
        kind: 'ship',
        label: done ? 'Spacecraft Diagnostics' : 'Inspect Spacecraft',
        targetId: 'damaged-spacecraft',
        distance: shipProx.distance,
      };
    }

    if (outpostTarget && !this.underground.isPlayerUnderground(playerPos)) {
      const dist = Math.hypot(
        playerPos.x - outpostTarget.position.x,
        playerPos.z - outpostTarget.position.z
      );
      if (!best || dist < best.distance) {
        best = {
          kind: outpostTarget.kind,
          label: `${outpostTarget.actionLabel}`,
          targetId: outpostTarget.kind,
          distance: dist,
        };
      }
    }

    if (undergroundTarget) {
      const dist =
        undergroundTarget.kind === 'ori_surface_debrief'
          ? 2.0
          : Math.hypot(
              playerPos.x - undergroundTarget.position.x,
              playerPos.y + 1.0 - undergroundTarget.position.y,
              playerPos.z - undergroundTarget.position.z
            );
      if (!best || dist < best.distance) {
        best = {
          kind: undergroundTarget.kind,
          label: `${undergroundTarget.actionLabel}`,
          targetId: undergroundTarget.kind,
          distance: dist,
        };
      }
    }

    return best;
  }

  private syncOutpostVisualsAndHud(): void {
    this.world.updateOutpostVisualState(
      this.outpost.getState(),
      this.outpost.getActiveColliders(),
      this.outpost.getProtectionBounds()
    );
    const pos = this.player
      ? this.player.state.position
      : { x: 0.5, y: 7, z: 1.5 };
    this.store.setOutpostState(this.outpost.getHudSnapshot(pos));
  }

  private syncUndergroundVisualsAndHud(): void {
    const pos = this.player
      ? this.player.state.position
      : { x: 0.5, y: 7, z: 1.5 };
    this.world.updateUndergroundVisualState(
      this.underground.getState(),
      this.underground.getActiveColliders(),
      (x, z) => this.underground.getMinSafeY(x, z),
      (x, z) => this.underground.getRecoveryPosition(x, z)
    );
    this.store.setUndergroundState(this.underground.getHudSnapshot(pos));
  }

  private syncMapSnapshot(): void {
    const pos = this.player
      ? this.player.state.position
      : { x: 0.5, y: 7, z: 1.5 };
    const yaw = this.player ? this.player.state.yaw : 0;
    this.store.setMapTelemetry({
      playerPos: { ...pos },
      playerYaw: yaw,
      landingPodPos: this.world.getLandingPodPosition(),
      spacecraftPos: this.world.getSpacecraftPosition(),
      outpostPos: this.outpost.getAnchor(),
      commsArrayPos: this.outpost.getCommsArrayPosition(),
      baseStructures: this.base.getStructures().map((s) => ({
        id: s.id,
        type: s.type,
        x: s.origin.x + 0.5,
        z: s.origin.z + 0.5,
        isPowered: s.isPowered,
      })),
    });
  }

  private syncInventorySnapshot(): void {
    const itemCounts: Partial<Record<ItemId, number>> = {};
    for (const id of ALL_ITEM_IDS) {
      const count = this.survival.inventory.getItemCount(id);
      if (count > 0) itemCounts[id] = count;
    }
    this.cachedItemCounts = itemCounts;
    this.store.setInventoryState({
      hotbarSize: this.survival.inventory.hotbarSize,
      selectedSlot: this.survival.inventory.getSelectedHotbarSlot(),
      slots: this.survival.inventory.getAllSlots(),
      equipment: this.survival.equipment.getSnapshot(),
      itemCounts,
    });
  }

  private syncSurvivalSnapshot(): void {
    const safeState = this.survival.getLastSafeZoneState();
    this.store.setSurvivalState({
      health: this.survival.health.getCurrentHealth(),
      maxHealth: this.survival.health.getMaxHealth(),
      healthPercent: this.survival.health.getHealthPercent(),
      isDead: this.survival.health.isDead(),
      oxygen: this.survival.oxygen.getCurrentOxygen(),
      maxOxygen: this.survival.oxygen.getMaxOxygen(),
      oxygenPercent: this.survival.oxygen.getOxygenPercent(),
      oxygenWarning: this.survival.oxygen.getWarningLevel(),
      inSafeZone: safeState.inSafeZone,
      safeZoneName: safeState.zone?.name ?? null,
      isRefilling: this.survival.oxygen.isRefilling(),
      nearWorkstation: this.survival.isNearWorkstation(),
    });
  }

  private syncShipSnapshot(): void {
    const prox = this.shipInteraction.evaluateProximity(this.player.state.position);
    const visualState = this.shipRepair.state.getVisualState();
    this.store.setShipState({
      inRange: prox.inRange,
      distance: prox.distance,
      repairedCount: visualState.repairedCount,
      totalCount: visualState.totalCount,
      visualState,
      systems: this.shipRepair.getSystemsHudList(),
    });
  }

  private syncLaunchPrepSnapshot(): void {
    this.store.setLaunchPrepState(
      this.launchPrep.getHudSnapshot(this.survival.inventory)
    );
  }

  private syncSpaceflightSnapshot(): void {
    const pos = this.player
      ? this.player.state.position
      : { x: 0, y: 0.02, z: 0.2 };
    const storyHud = this.story.getHudState();
    const hasNavCore =
      this.survival.inventory.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1;
    const snap = this.spaceflight.getHudSnapshot({
      playerPos: pos,
      completedChapterIds: storyHud.chapterCompletedIds,
      launchPrep: this.launchPrep,
      hasNavCoreInInventory: hasNavCore,
    });
    this.store.setSpaceflightState(snap);
    this.spaceflightScene.applySpaceflightState(this.spaceflight.getState());
  }

  private syncBaseSnapshot(): void {
    this.store.setBaseState({
      buildMode: this.buildMode,
      selectedStructureId: this.selectedStructureId,
      rotationQuarterTurns: this.buildRotationQuarterTurns,
      canPlacePreview: this.currentPlacementValidation?.canPlace ?? false,
      previewReason: this.currentPlacementValidation?.reason ?? null,
      structureCount: this.base.getStructureCount(),
      power: this.base.getPowerState(),
    });
  }

  private syncStorageSnapshot(): void {
    if (!this.openStorageId) {
      this.store.setStorageState({
        isOpen: false,
        containerId: null,
        containerName: 'Storage Container',
        capacity: STORAGE_CONTAINER_SLOTS,
        usedSlots: 0,
        slots: Array.from({ length: STORAGE_CONTAINER_SLOTS }, (_, i) =>
          createEmptySlot(i)
        ),
      });
      return;
    }

    const slots = this.base.getContainerSlots(this.openStorageId);
    const usedSlots = this.base.getContainerUsedSlots(this.openStorageId);
    this.store.setStorageState({
      isOpen: true,
      containerId: this.openStorageId,
      containerName: 'Storage Container',
      capacity: slots.length || STORAGE_CONTAINER_SLOTS,
      usedSlots,
      slots,
    });
  }

  private syncObjectivesSnapshot(): void {
    const storyHud = this.story.getHudState();
    const objectiveHud = evaluateObjectives({
      hasMinedOrCraftedComponents: this.hasMinedOrCraftedComponents,
      shipState: this.shipRepair.state,
      baseStructureCount: this.base.getStructureCount(),
      powerState: this.base.getPowerState(),
      itemCounts: this.cachedItemCounts,
      activeMission: storyHud.activeMission,
      chapterLabel: `CH ${storyHud.currentChapterNumber} · ${storyHud.currentChapterTitle.toUpperCase()}`,
    });
    this.store.setObjectives(objectiveHud);
  }

  private refreshTargetRaycast(): void {
    if (this.isAnyModalOpen()) {
      this.currentTarget = null;
      this.world.setTargetHighlight(null);
      this.world.updatePlacementPreview(null);
      this.store.setTargetBlock(null);
      return;
    }

    if (this.buildMode) {
      this.currentTarget = null;
      this.world.setTargetHighlight(null);
      this.store.setTargetBlock(null);
      this.refreshPlacementPreview();
      return;
    }

    const cam = this.cameraController.camera;
    cam.getWorldDirection(_camForward);
    _playerEye.x = this.player.state.position.x;
    _playerEye.y = this.player.state.position.y + PLAYER_EYE_HEIGHT;
    _playerEye.z = this.player.state.position.z;

    this.currentTarget = this.world.raycastTarget(
      cam.position,
      _camForward,
      _playerEye
    );
    this.world.setTargetHighlight(this.currentTarget);

    if (this.currentTarget) {
      const def = BLOCK_REGISTRY[this.currentTarget.blockType];
      this.store.setTargetBlock({
        blockType: this.currentTarget.blockType,
        name: def?.name ?? 'Block',
        distance: this.currentTarget.distance,
        isProtected: this.currentTarget.isProtected,
        coords: this.currentTarget.voxelPos,
      });
      if (this.store.getSnapshot().gameState === GameState.PLAYING) {
        this.story.recordObjectInspected();
      }
    } else {
      this.store.setTargetBlock(null);
    }
  }

  private syncAstronautVisibility(): void {
    const state = this.store.getSnapshot().gameState;
    const mode = this.cameraController.getMode();
    const visible =
      state === GameState.MENU ||
      state === GameState.LOADING ||
      state === GameState.CINEMATIC ||
      mode === CameraMode.THIRD_PERSON;
    this.player.character.setVisible(visible);
  }

  private updateFrame(dt: number): void {
    const state = this.store.getSnapshot().gameState;

    if (state === GameState.CINEMATIC) {
      this.player.updateIdleOnly(dt, this.world);
      this.world.update(dt);

      if (this.spaceflightCinematic.isActive()) {
        const { hud, finished } = this.spaceflightCinematic.update(
          dt,
          this.cameraController.camera,
          this.world.getSpacecraftPosition(),
          () => {
            this.applySpaceflightEnvironmentMode(true);
            this.player.restoreState(
              { x: 0, y: 0.02, z: 0.2 },
              0,
              0,
              0,
              this.world
            );
          }
        );
        this.spaceflightScene.update(dt);
        this.sky.update(dt * 0.5, this.cameraController.camera.position);
        this.store.setCinematicState(hud);
        this.renderSystem.render(this.cameraController.camera);
        if (finished) {
          this.finishSpaceflightCinematic();
        }
        return;
      }

      if (this.openingCinematic.isInteractiveCockpitActive()) {
        const { dx, dy } = this.input.consumeLookDeltas();
        if (dx !== 0 || dy !== 0) {
          this.openingCinematic.applyCockpitLook(dx, dy);
        }
      }
      const { hud, finished } = this.openingCinematic.update(
        dt,
        this.cameraController.camera,
        this.player.state.position,
        this.world.getLandingPodPosition()
      );
      this.sky.update(dt * 0.5, this.cameraController.camera.position);
      this.store.setCinematicState(hud);
      this.renderSystem.render(this.cameraController.camera);
      if (finished) {
        this.finishOpeningCinematic();
      }
      return;
    }

    if (state === GameState.PLAYING) {
      const modalOpen = this.isAnyModalOpen();
      const inputSnap = this.input.sample();
      const inSpace = this.spaceflight.isInSpaceflight();

      if (!modalOpen && !inSpace) {
        const prevElevY = this.underground.getState().elevatorY;
        const { elevatorDeltaY } = this.underground.update(
          dt,
          this.player.state.position
        );
        if (elevatorDeltaY !== 0) {
          this.world.updateUndergroundVisualState(
            this.underground.getState(),
            this.underground.getActiveColliders(),
            (x, z) => this.underground.getMinSafeY(x, z),
            (x, z) => this.underground.getRecoveryPosition(x, z)
          );
          if (
            this.underground.isPlayerStandingOnElevator(
              this.player.state.position,
              prevElevY
            )
          ) {
            this.player.state.position.y += elevatorDeltaY;
            this.player.state.velocity.y = 0;
            this.player.state.grounded = true;
          }
        }
      }

      this.player.update(dt, inputSnap, this.world, this.audio);

      if (inSpace) {
        this.spaceflight.update(dt);
        this.spaceflightScene.update(dt);
      } else {
        const isSubglacial = this.underground.isPlayerUnderground(
          this.player.state.position
        );
        if (isSubglacial !== this.lastUndergroundAtmosphere) {
          this.lastUndergroundAtmosphere = isSubglacial;
          this.sky.setUndergroundAtmosphere(
            isSubglacial,
            this.renderSystem.scene
          );
          this.audio.setAmbienceScene(
            isSubglacial ? 'underground_ice' : 'alien_moon'
          );
        }
      }

      // Step survival simulation & alien moon ambient resonance
      if (!modalOpen) {
        this.survival.update(dt, this.player.state.position);
        this.story.update(dt);
        if (!inSpace) {
          this.moonResonanceTimer -= dt;
          if (this.moonResonanceTimer <= 0) {
            this.moonResonanceTimer = 34 + Math.random() * 18;
            this.audio.playDistantMoonResonance();
          }
        }
      }

      // Subtle low-oxygen audio warning pulse outside safe zones
      const safeState = this.survival.getLastSafeZoneState();
      const warning = this.survival.oxygen.getWarningLevel();
      if (
        !modalOpen &&
        (warning === 'critical' || warning === 'depleted') &&
        !safeState.inSafeZone
      ) {
        this.warningBeepTimer += dt;
        if (this.warningBeepTimer >= 2.2) {
          this.warningBeepTimer = 0;
          this.audio.playWarningBeep();
        }
      } else {
        this.warningBeepTimer = 0;
      }

      // Stream terrain chunks dynamically around player (budgeted per frame)
      const pendingStreamCount = inSpace
        ? 0
        : this.world.updateStreaming(
            this.player.state.position.x,
            this.player.state.position.z
          );

      // Keep placed base structures synced with chunk streaming visibility
      if (!inSpace) {
        this.base.syncLoadedChunks((cx, cz) =>
          this.world.streamer.isChunkLoaded(cx, cz)
        );
      }

      this.world.update(dt);
      if (this.recentMiningTimer > 0) {
        this.recentMiningTimer = Math.max(0, this.recentMiningTimer - dt);
      }
      if (!inSpace && !modalOpen) {
        const playerSpeed = Math.hypot(
          this.player.state.velocity.x,
          this.player.state.velocity.z
        );
        const hasBeaconLight = this.world.getPortableLightPositions().length > 0;
        this.creatureManager.update(
          dt,
          this.player.state.position,
          playerSpeed,
          this.recentMiningTimer > 0,
          hasBeaconLight,
          this.world.generator.getSeed(),
          (wx, wz) => this.world.getSurfaceY(wx, wz)
        );
        this.creatureRenderer.group.visible = true;
        this.creatureRenderer.update(this.creatureManager.getActiveCreatures());
      } else if (inSpace) {
        this.creatureRenderer.group.visible = false;
      }
      this.cameraController.update(dt, state, this.player.state, this.world);
      this.sky.update(dt, this.cameraController.camera.position);

      // Single DDA voxel target raycast OR Build Mode placement preview per frame
      this.refreshTargetRaycast();

      if (this.feedbackTimer > 0) {
        this.feedbackTimer -= dt;
        if (this.feedbackTimer <= 0) {
          this.store.clearActionFeedback();
        }
      }

      // Throttle HUD coordinate/chunk/survival/story telemetry notifications to <= 10Hz
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.1) {
        this.hudSyncTimer = 0;
        const pos = this.player.state.position;
        this.store.setPlayerTelemetry(pos, this.player.state.grounded);
        this.store.setStreamingTelemetry(
          this.world.getChunkCount(),
          pendingStreamCount,
          this.world.streamer.getCenterChunk()
        );
        this.syncSurvivalSnapshot();
        this.syncShipSnapshot();
        this.syncBaseSnapshot();
        this.syncSpaceflightSnapshot();
        this.store.setUndergroundState(this.underground.getHudSnapshot(pos));
        this.store.setInteractionPrompt(this.computeInteractionPrompt());

        // Evaluate Chapter 2 Outpost proximity, interior entry & atmospheric cues
        const outpostProx = this.outpost.evaluateProximity(pos);
        this.store.setOutpostState(this.outpost.getHudSnapshot(pos));
        this.syncMapSnapshot();

        // Update exploration tracking and navigation guidance
        const isUnderground = this.lastUndergroundAtmosphere;
        const newDiscovery = this.exploration.recordPosition(pos, isUnderground);
        if (newDiscovery) {
          this.audio.playOriChime('info');
          this.persistence?.markDirty('exploration-discovery');
        }

        const activeWaypoint = this.waypoints.getActiveWaypoint();
        let compassWaypoint = activeWaypoint;
        if (!activeWaypoint || activeWaypoint.id === 'landing_pod_wp') {
          const storyHud = this.story.getHudState();
          const missionId = storyHud.activeMission?.id;
          if (!this.story.isSuitDiagnosticCompleted()) {
            compassWaypoint = {
              id: 'mission_pod',
              name: 'Landing Pod',
              position: this.world.getLandingPodPosition(),
              layer: 'surface',
              isCustom: false,
            };
          } else if (
            storyHud.currentChapterId === 'ch2_silent_outpost'
          ) {
            compassWaypoint = {
              id: 'mission_outpost',
              name: 'Outpost-04',
              position: this.world.getOutpostPosition(),
              layer: 'surface',
              isCustom: false,
            };
          } else if (
            storyHud.currentChapterId === 'ch3_beneath_the_ice'
          ) {
            const outpostPos = this.world.getOutpostPosition();
            compassWaypoint = {
              id: 'mission_sector_b',
              name: isUnderground ? 'Sub-Glacial Lab' : 'Sector-B Entry',
              position: isUnderground
                ? { x: outpostPos.x, y: -18, z: outpostPos.z - 14 }
                : outpostPos,
              layer: isUnderground ? 'underground' : 'surface',
              isCustom: false,
            };
          } else if (
            missionId === 'ch1_m4_shelter' ||
            storyHud.currentChapterId === 'ch4_last_hope' ||
            storyHud.currentChapterId === 'ch1_alone_on_nova7'
          ) {
            compassWaypoint = {
              id: 'mission_ship',
              name: 'Aethelgard-IV',
              position: this.world.getSpacecraftPosition(),
              layer: 'surface',
              isCustom: false,
            };
          }
        }
        const guidance = computeNavigationGuidance(
          pos,
          this.player.state.yaw,
          compassWaypoint,
          isUnderground
        );
        this.store.setNavigationGuidance(guidance);

        if (!modalOpen && !inSpace) {
          const isSubglacial = this.lastUndergroundAtmosphere;
          const storyHud = this.story.getHudState();
          if (
            !isSubglacial &&
            !this.ch2ApproachSpoken &&
            outpostProx.distance <= 24 &&
            storyHud.currentChapterId === 'ch2_silent_outpost'
          ) {
            this.ch2ApproachSpoken = true;
            if (!this.store.getSnapshot().activeTransmission) {
              this.voice.playDialogue('ch2_approach_outpost');
            }
          }

          if (!isSubglacial && outpostProx.justDiscovered) {
            this.story.recordOutpostDiscovered();
          }

          if (!isSubglacial && outpostProx.justEntered) {
            this.story.recordOutpostEntered();
            if (
              !this.outpost.getState().auxiliaryPowerRestored &&
              !this.ch2DarkStationSpoken
            ) {
              this.ch2DarkStationSpoken = true;
              if (!this.store.getSnapshot().activeTransmission) {
                this.voice.playDialogue('ch2_enter_dark_station');
              }
            }
          }

          // Subtle environmental soundscapes for Chapter 2
          if (!isSubglacial && outpostProx.room !== 'exterior') {
            this.outpostAmbienceTimer -= 0.1;
            if (this.outpostAmbienceTimer <= 0) {
              this.outpostAmbienceTimer = 7.5 + Math.random() * 6.5;
              if (this.outpost.getState().auxiliaryPowerRestored) {
                this.audio.playElectricalHumPulse();
              } else {
                this.audio.playMetalCreak();
              }
            }
          } else if (
            !isSubglacial &&
            storyHud.activeMission?.id === 'ch2_m1_follow_signal' &&
            outpostProx.distance < 110
          ) {
            this.distantRadioTimer -= 0.1;
            if (this.distantRadioTimer <= 0) {
              this.distantRadioTimer = 6.5 + Math.random() * 4.0;
              this.audio.playDistantRadioPulse();
            }
          }

          // Record real gameplay movement & camera rotation for Chapter 1 Story objectives
          const storyDist = Math.hypot(
            pos.x - this.lastStoryMovePos.x,
            pos.z - this.lastStoryMovePos.z
          );
          const yawDelta = Math.abs(this.player.state.yaw - this.lastStoryYaw);
          const pitchDelta = Math.abs(
            this.player.state.pitch - this.lastStoryPitch
          );
          const rotated = yawDelta > 0.12 || pitchDelta > 0.08;
          if (storyDist > 0.08 || rotated) {
            this.lastStoryMovePos = { x: pos.x, y: pos.y, z: pos.z };
            if (rotated) {
              this.lastStoryYaw = this.player.state.yaw;
              this.lastStoryPitch = this.player.state.pitch;
            }
            this.story.recordMovement(storyDist, rotated);
          }

          this.story.recordSafeZoneStatus(safeState.inSafeZone, warning);
        }

        // Mark dirty without spam-debouncing whenever astronaut explores >2.5m
        const movedDist = Math.hypot(
          pos.x - this.lastTrackedSavePos.x,
          pos.y - this.lastTrackedSavePos.y,
          pos.z - this.lastTrackedSavePos.z
        );
        if (movedDist >= 2.5) {
          this.lastTrackedSavePos = { x: pos.x, y: pos.y, z: pos.z };
          this.persistence.markDirty('player-moved', false);
        }
      }
    } else if (state === GameState.LOADING) {
      return;
    } else if (state === GameState.MENU) {
      this.player.updateIdleOnly(dt, this.world);
      this.world.update(dt);
      this.cameraController.update(dt, state, this.player.state, this.world);
      this.sky.update(dt, this.cameraController.camera.position);
    } else if (state === GameState.PAUSED || state === GameState.DEAD) {
      // Freeze all survival timers, physics, and world animations when paused or dead
      this.sky.update(0, this.cameraController.camera.position);
    }

    this.renderSystem.render(this.cameraController.camera);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.bootTimerId) {
      window.clearTimeout(this.bootTimerId);
      this.bootTimerId = 0;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.onPageHide);
    }
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
    this.openingCinematic.stopAndCleanup();
    this.spaceflightCinematic.stop();
    this.voice.dispose();
    this.persistence.dispose();
    this.loop.stop();
    this.input.dispose();
    this.renderSystem.scene.remove(this.cameraController.camera);
    this.cameraController.dispose();
    this.player.dispose(this.renderSystem.scene);
    this.creatureRenderer.dispose();
    this.spaceflightScene.dispose(this.renderSystem.scene);
    this.world.dispose(this.renderSystem.scene);
    this.sky.dispose(this.renderSystem.scene);
    this.audio.dispose();
    this.renderSystem.dispose();
  }
}
