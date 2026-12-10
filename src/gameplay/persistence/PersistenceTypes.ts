import { CameraMode, Vec3 } from '../../engine/types';
import { VoxelModificationRecord } from '../../world/VoxelModificationStore';
import { SerializedAssistanceState } from '../assistance/AssistanceTypes';
import { BaseStructureId } from '../base/BaseTypes';
import { SerializedInventory } from '../inventory/ItemTypes';
import { SerializedLaunchPrepState } from '../launch/LaunchPrepTypes';
import { SerializedNavigationState } from '../navigation/NavigationTypes';
import { SerializedOutpostState } from '../outpost/OutpostTypes';
import { SerializedResearchState } from '../research/ResearchTypes';
import { ShipSystemId } from '../ship/ShipTypes';
import { SerializedSpaceflightState } from '../spaceflight/SpaceflightTypes';
import { SerializedStoryCodexState } from '../story/StoryCodex';
import { SerializedStoryState } from '../story/StoryTypes';
import { SerializedCreatureState } from '../creatures/CreatureTypes';
import { EquipmentSnapshot } from '../survival/EquipmentSystem';
import { SerializedUndergroundState } from '../underground/UndergroundTypes';

export const SAVE_SCHEMA_VERSION = 8;
export const GAME_VERSION = '1.0.0';
export const PRIMARY_SAVE_SLOT_ID = 'primary-world';

export const MAX_VOXEL_MODIFICATIONS = 250_000;
export const MAX_BASE_STRUCTURES = 5_000;
export const MAX_PORTABLE_LIGHTS = 512;

export interface SaveWorldMetadata {
  saveId: string;
  slotId: string;
  schemaVersion: number;
  gameVersion: string;
  seed: number;
  createdAt: number;
  updatedAt: number;
  revision: number;
}

export interface SerializedPlayerState {
  position: Vec3;
  yaw: number;
  pitch: number;
  bodyYaw: number;
  cameraMode: CameraMode;
  health: number;
  maxHealth: number;
  oxygen: number;
  maxOxygen: number;
  equipment: EquipmentSnapshot;
  hasMinedOrCraftedComponents: boolean;
}

export interface SerializedBaseStructure {
  id: string;
  type: BaseStructureId;
  origin: Vec3;
  rotationQuarterTurns: number;
  isPowered: boolean;
}

export interface SerializedStorageContainer {
  structureId: string;
  capacity: number;
  inventory: SerializedInventory;
}

export interface SerializedSpaceshipState {
  repairedSystems: ShipSystemId[];
}

export interface SaveGameV1 {
  schemaVersion: 1;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
}

export interface SaveGameV2 {
  schemaVersion: 2;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
}

export interface SaveGameV3 {
  schemaVersion: 3;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
  outpost: SerializedOutpostState;
}

export interface SaveGameV4 {
  schemaVersion: 4;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
  outpost: SerializedOutpostState;
  underground: SerializedUndergroundState;
}

export interface SaveGameV5 {
  schemaVersion: 5;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
  outpost: SerializedOutpostState;
  underground: SerializedUndergroundState;
  launchPrep: SerializedLaunchPrepState;
}

export interface SaveGameV6 {
  schemaVersion: 6;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
  outpost: SerializedOutpostState;
  underground: SerializedUndergroundState;
  launchPrep: SerializedLaunchPrepState;
  spaceflight: SerializedSpaceflightState;
}

export interface SaveGameV7 {
  schemaVersion: 7;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
  outpost: SerializedOutpostState;
  underground: SerializedUndergroundState;
  launchPrep: SerializedLaunchPrepState;
  spaceflight: SerializedSpaceflightState;
  assistance: SerializedAssistanceState;
  navigation: SerializedNavigationState;
  research: SerializedResearchState;
  storyCodex: SerializedStoryCodexState;
}

export interface SaveGameV8 {
  schemaVersion: 8;
  metadata: SaveWorldMetadata;
  player: SerializedPlayerState;
  inventory: SerializedInventory;
  voxelModifications: VoxelModificationRecord[];
  portableLights: Vec3[];
  spaceship: SerializedSpaceshipState;
  baseStructures: SerializedBaseStructure[];
  storageContainers: SerializedStorageContainer[];
  story: SerializedStoryState;
  outpost: SerializedOutpostState;
  underground: SerializedUndergroundState;
  launchPrep: SerializedLaunchPrepState;
  spaceflight: SerializedSpaceflightState;
  assistance: SerializedAssistanceState;
  navigation: SerializedNavigationState;
  research: SerializedResearchState;
  storyCodex: SerializedStoryCodexState;
  creatures: SerializedCreatureState;
}

export type SaveGame = SaveGameV8;

export interface SaveRecordEnvelope {
  slotId: string;
  checksum: string;
  savedAt: number;
  payload: SaveGame;
}

export interface SaveBackupRecord {
  slotId: string;
  backupId: string;
  savedAt: number;
  checksum: string;
  payload: SaveGame;
}

export interface SaveMetadataRecord {
  key: string;
  value: string | number | boolean | null;
  updatedAt: number;
}

export interface SaveSlotSummary {
  slotId: string;
  saveId: string;
  seed: number;
  createdAt: number;
  updatedAt: number;
  revision: number;
  schemaVersion: number;
  repairedSystemsCount: number;
  totalSystemsCount: number;
  structureCount: number;
  modificationCount: number;
  recoveredFromBackup?: boolean;
  chapterNumber?: number;
  chapterTitle?: string;
  missionTitle?: string;
  inSpaceflight?: boolean;
  campaignCompleted?: boolean;
}

export type PersistenceStatus =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'loading'
  | 'error'
  | 'unavailable';

export interface PersistenceHudState {
  storageAvailable: boolean;
  status: PersistenceStatus;
  hasSave: boolean;
  saveSummary: SaveSlotSummary | null;
  lastSavedAt: number | null;
  isRestoring: boolean;
  errorMessage: string | null;
  recoveryNotice: string | null;
}

export interface SaveValidationResult {
  valid: boolean;
  errors: string[];
}

export type MigrationErrorCode =
  | 'INVALID_PAYLOAD'
  | 'UNSUPPORTED_FUTURE_VERSION'
  | 'MIGRATION_FAILED'
  | 'POST_MIGRATION_VALIDATION_FAILED';

export interface MigrationResult {
  ok: boolean;
  save?: SaveGame;
  fromVersion?: number;
  toVersion?: number;
  migrated: boolean;
  errorCode?: MigrationErrorCode;
  errors: string[];
}

export type PersistenceErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'UNAVAILABLE'
  | 'TRANSACTION_ABORTED'
  | 'VALIDATION_FAILED'
  | 'UNKNOWN';

export interface SaveCommitResult {
  ok: boolean;
  savedAt?: number;
  revision?: number;
  errorCode?: PersistenceErrorCode;
  errorMessage?: string;
}

export type SaveLoadStatus =
  | 'ok'
  | 'empty'
  | 'recovered_from_backup'
  | 'corrupt'
  | 'unavailable';

export interface SaveLoadResult {
  status: SaveLoadStatus;
  save?: SaveGame;
  migrated?: boolean;
  recoveredFromBackup: boolean;
  notice?: string;
  errorMessage?: string;
}

export interface PersistenceBackend {
  isAvailable(): Promise<boolean>;
  commitSaveAtomic(
    slotId: string,
    payload: SaveGame
  ): Promise<SaveCommitResult>;
  archivePrimaryAndReset(
    slotId: string,
    freshPayload: SaveGame
  ): Promise<SaveCommitResult>;
  readPrimaryRaw(slotId: string): Promise<unknown | null>;
  readBackupRaw(slotId: string): Promise<unknown | null>;
  listPrimaryRaw(): Promise<unknown[]>;
  deleteSlot(slotId: string): Promise<void>;
  close(): void;
}

