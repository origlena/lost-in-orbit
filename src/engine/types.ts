import { SubtitleHudState } from '../audio/VoiceManager';
import { BaseHudState, BaseStructureId, StorageHudState } from '../gameplay/base/BaseTypes';
import { InventorySlot } from '../gameplay/inventory/InventorySlot';
import { ItemId } from '../gameplay/inventory/ItemTypes';
import { LaunchPrepHudSnapshot } from '../gameplay/launch/LaunchPrepTypes';
import {
  OutpostHudSnapshot,
  OutpostInteractableKind,
} from '../gameplay/outpost/OutpostTypes';
import { PersistenceHudState } from '../gameplay/persistence/PersistenceTypes';
import { ObjectiveHudState } from '../gameplay/progression/ObjectiveTracker';
import { ShipHudState } from '../gameplay/ship/ShipTypes';
import {
  SpaceflightHudSnapshot,
  SpaceflightStationId,
} from '../gameplay/spaceflight/SpaceflightTypes';
import {
  CinematicHudState,
  StoryHudState,
  TransmissionSequenceHud,
} from '../gameplay/story/StoryTypes';
import { EquipmentSnapshot } from '../gameplay/survival/EquipmentSystem';
import { OxygenWarningLevel } from '../gameplay/survival/OxygenSystem';
import { NavigationGuidance } from '../gameplay/navigation/NavigationGuidanceSystem';
import type { HybridNavigationHudState } from '../navigation/NavigationManager';
import type { CampaignHudState } from '../story/campaign/CampaignTypes';
import type { MysteryBoardHudState } from '../story/investigation';
import {
  UndergroundHudSnapshot,
  UndergroundInteractableKind,
} from '../gameplay/underground/UndergroundTypes';
import { ChunkCoord } from '../world/VoxelCoordinates';
import { VoxelBlockType } from '../world/VoxelTypes';
import { SerializedCreatureState } from '../gameplay/creatures/CreatureTypes';
import { AssetDebugHudState } from '../assets/AssetDiagnostics';
import { WorldRuntimeType } from '../world/runtime/WorldRuntimeTypes';
import { GameSettings } from './SettingsTypes';

export enum GameState {
  LOADING = 'loading',
  MENU = 'menu',
  CINEMATIC = 'cinematic',
  PLAYING = 'playing',
  PAUSED = 'paused',
  DEAD = 'dead',
}

export enum InputMode {
  MENU = 'MENU',
  CINEMATIC = 'CINEMATIC',
  GAMEPLAY = 'GAMEPLAY',
  UI_FOCUSED = 'UI_FOCUSED',
  PAUSED = 'PAUSED',
}

export enum CameraMode {
  FIRST_PERSON = 'first-person',
  THIRD_PERSON = 'third-person',
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface StaticBoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export const HOTBAR_BLOCKS: readonly VoxelBlockType[] = [
  VoxelBlockType.REGOLITH,
  VoxelBlockType.BASALT,
  VoxelBlockType.OBSIDIAN,
  VoxelBlockType.CRYSTAL_ORE,
  VoxelBlockType.CRATER_DUST,
  VoxelBlockType.ALLOY_PLATE,
];

export interface TargetBlockHudInfo {
  blockType: VoxelBlockType;
  name: string;
  distance: number;
  isProtected: boolean;
  coords: Vec3;
}

export type OutpostModalKind =
  | 'power_panel'
  | 'aux_power'
  | 'research_terminal'
  | 'comms_console'
  | 'comms_array'
  | 'sealed_panel';

export type UndergroundModalKind =
  | 'elevator_control'
  | 'complex_access'
  | 'lab_power'
  | 'log_1'
  | 'log_2'
  | 'log_3'
  | 'nav_locker'
  | 'signal_receiver'
  | 'frequency_console'
  | 'archive_power'
  | 'nav_archive'
  | 'surface_debrief';

export interface InteractionPromptHud {
  kind:
    | 'ship'
    | 'storage'
    | 'pod_diagnostic'
    | OutpostInteractableKind
    | UndergroundInteractableKind
    | SpaceflightStationId;
  label: string;
  targetId: string;
  distance: number;
}

export interface MapStructureMarker {
  id: string;
  type: BaseStructureId;
  x: number;
  z: number;
  isPowered: boolean;
}

export interface PlanetaryMapHudState {
  isOpen: boolean;
  playerPos: Vec3;
  playerYaw: number;
  landingPodPos: Vec3;
  spacecraftPos: Vec3;
  outpostPos: Vec3;
  commsArrayPos: Vec3;
  baseStructures: MapStructureMarker[];
}

export interface ActionFeedbackHud {
  text: string;
  kind: 'mine' | 'place' | 'pick' | 'craft' | 'survival' | 'repair' | 'error';
  id: number;
}

export interface SurvivalHudState {
  health: number;
  maxHealth: number;
  healthPercent: number;
  isDead: boolean;
  oxygen: number;
  maxOxygen: number;
  oxygenPercent: number;
  oxygenWarning: OxygenWarningLevel;
  inSafeZone: boolean;
  safeZoneName: string | null;
  isRefilling: boolean;
  nearWorkstation: boolean;
}

export interface InventoryHudState {
  isOpen: boolean;
  hotbarSize: number;
  selectedSlot: number;
  slots: InventorySlot[];
  equipment: EquipmentSnapshot;
  itemCounts: Partial<Record<ItemId, number>>;
}

/**
 * Serializable per-tick player input command.
 * Structured cleanly so future multiplayer can transmit or replay input frames.
 */
export interface InputSnapshot {
  moveForward: number; // -1..1
  moveRight: number; // -1..1
  jumpPressed: boolean;
  jumpHeld: boolean;
  sprintHeld: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}

/**
 * Serializable actor state snapshot, extensible for remote multiplayer astronauts.
 */
export interface PlayerState {
  id: string;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  bodyYaw: number;
  grounded: boolean;
  isMoving: boolean;
  horizontalSpeed: number;
}

export interface TerrainDebugHudState {
  enabled: boolean;
  chunkCount: number;
  currentChunkX: number;
  currentChunkZ: number;
  boundsLabel: string;
  debugLOD?: boolean;
  debugStreaming?: boolean;
  lodSummary?: string;
  streamingSummary?: string;
}

export interface HudSnapshot {
  gameState: GameState;
  inputMode: InputMode;
  cameraMode: CameraMode;
  worldRuntimeType: WorldRuntimeType;
  terrainDebug: TerrainDebugHudState | null;
  assetDebug: AssetDebugHudState | null;
  pointerLocked: boolean;
  muted: boolean;
  isSettingsOpen: boolean;
  settings: GameSettings;
  subtitle: SubtitleHudState | null;
  loadingProgress: number;
  loadingStage: string;
  playerCoords: Vec3;
  playerChunk: ChunkCoord;
  grounded: boolean;
  chunkCount: number;
  streamingChunks: number;
  selectedSlot: number;
  selectedBlock: VoxelBlockType;
  targetBlock: TargetBlockHudInfo | null;
  interactionPrompt: InteractionPromptHud | null;
  actionFeedback: ActionFeedbackHud | null;
  survival: SurvivalHudState;
  inventory: InventoryHudState;
  ship: ShipHudState;
  base: BaseHudState;
  storage: StorageHudState;
  objectives: ObjectiveHudState;
  persistence: PersistenceHudState;
  story: StoryHudState;
  outpost: OutpostHudSnapshot;
  underground: UndergroundHudSnapshot;
  launchPrep: LaunchPrepHudSnapshot;
  spaceflight: SpaceflightHudSnapshot;
  map: PlanetaryMapHudState;
  activeOutpostModal: OutpostModalKind | null;
  activeUndergroundModal: UndergroundModalKind | null;
  activeSpaceflightStation: SpaceflightStationId | null;
  isCampaignEndingOpen: boolean;
  activeTransmission: TransmissionSequenceHud | null;
  cinematic: CinematicHudState;
  webglError: string | null;
  isOriCompanionOpen: boolean;
  isResearchDatabaseOpen: boolean;
  isStoryCodexOpen: boolean;
  isCreatureGuideOpen: boolean;
  creatureState: SerializedCreatureState;
  navigationGuidance: NavigationGuidance | null;
  hybridNavigation: HybridNavigationHudState;
  campaign: CampaignHudState;
  isMysteryBoardOpen: boolean;
  mysteryBoard: MysteryBoardHudState;
}

