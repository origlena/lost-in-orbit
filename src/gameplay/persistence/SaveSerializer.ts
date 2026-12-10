import { CameraMode, Vec3 } from '../../engine/types';
import { VoxelModificationRecord } from '../../world/VoxelModificationStore';
import {
  createDefaultAssistanceState,
  SerializedAssistanceState,
} from '../assistance/AssistanceTypes';
import { EquipmentSlot, SerializedInventory } from '../inventory/ItemTypes';
import {
  createDefaultLaunchPrepState,
  SerializedLaunchPrepState,
} from '../launch/LaunchPrepTypes';
import {
  createDefaultNavigationState,
  SerializedNavigationState,
} from '../navigation/NavigationTypes';
import {
  createDefaultOutpostState,
  SerializedOutpostState,
} from '../outpost/OutpostTypes';
import {
  createDefaultResearchState,
  SerializedResearchState,
} from '../research/ResearchTypes';
import { ShipSystemId } from '../ship/ShipTypes';
import { createDefaultSpaceflightState } from '../spaceflight/SpaceflightSystem';
import { SerializedSpaceflightState } from '../spaceflight/SpaceflightTypes';
import { createDefaultStoryState } from '../story/CampaignData';
import {
  createDefaultStoryCodexState,
  SerializedStoryCodexState,
} from '../story/StoryCodex';
import { SerializedStoryState } from '../story/StoryTypes';
import {
  createDefaultCreatureState,
  SerializedCreatureState,
} from '../creatures/CreatureTypes';
import { EquipmentSnapshot } from '../survival/EquipmentSystem';
import {
  createDefaultUndergroundState,
  SerializedUndergroundState,
} from '../underground/UndergroundTypes';
import {
  GAME_VERSION,
  SAVE_SCHEMA_VERSION,
  SaveGame,
  SerializedBaseStructure,
  SerializedStorageContainer,
} from './PersistenceTypes';

export interface SaveSnapshotSource {
  getWorldSeed: () => number;
  getPlayerPosition: () => Vec3;
  getPlayerOrientation: () => { yaw: number; pitch: number; bodyYaw: number };
  getCameraMode: () => CameraMode;
  getHealthState: () => { current: number; max: number };
  getOxygenState: () => { current: number; max: number };
  getEquipmentSnapshot: () => EquipmentSnapshot;
  getHasMinedOrCraftedComponents: () => boolean;
  getSerializedInventory: () => SerializedInventory;
  getVoxelModifications: () => VoxelModificationRecord[];
  getPortableLights: () => Vec3[];
  getRepairedShipSystems: () => ShipSystemId[];
  getSerializedBaseStructures: () => SerializedBaseStructure[];
  getSerializedStorageContainers: () => SerializedStorageContainer[];
  getStoryState?: () => SerializedStoryState;
  getOutpostState?: () => SerializedOutpostState;
  getUndergroundState?: () => SerializedUndergroundState;
  getLaunchPrepState?: () => SerializedLaunchPrepState;
  getSpaceflightState?: () => SerializedSpaceflightState;
  getAssistanceState?: () => SerializedAssistanceState;
  getNavigationState?: () => SerializedNavigationState;
  getResearchState?: () => SerializedResearchState;
  getStoryCodexState?: () => SerializedStoryCodexState;
  getCreatureState?: () => SerializedCreatureState;
}

export interface SnapshotMetadataContext {
  saveId: string;
  slotId: string;
  createdAt: number;
  revision: number;
  now?: number;
}

/**
 * Generates a fresh positive integer world seed guaranteed to differ from `previousSeed`.
 */
export function generateNewWorldSeed(previousSeed?: number): number {
  const entropy =
    (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) & 0x7fffffff;
  let candidate = (entropy % 899_999) + 100_000;
  if (previousSeed !== undefined && candidate === previousSeed) {
    candidate = ((candidate + 7919) % 899_999) + 100_000;
  }
  return candidate;
}

export function generateSaveId(now = Date.now()): string {
  const rand = Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, '0');
  return `world-${now.toString(36)}-${rand}`;
}

/**
 * Synchronously captures a completely self-contained, deep-copied SaveGameV2 snapshot
 * from authoritative simulation systems. Contains zero references to mutable live state
 * and excludes all transient UI, modal, raycast, input, or build-preview state.
 */
export function captureWorldSnapshot(
  source: SaveSnapshotSource,
  context: SnapshotMetadataContext
): SaveGame {
  const now = context.now ?? Date.now();
  const pos = source.getPlayerPosition();
  const orient = source.getPlayerOrientation();
  const health = source.getHealthState();
  const oxygen = source.getOxygenState();
  const equipment = source.getEquipmentSnapshot();
  const inv = source.getSerializedInventory();
  const mods = source.getVoxelModifications();
  const lights = source.getPortableLights();
  const repairedSystems = source.getRepairedShipSystems();
  const structures = source.getSerializedBaseStructures();
  const storages = source.getSerializedStorageContainers();
  const rawStory = source.getStoryState
    ? source.getStoryState()
    : createDefaultStoryState();
  const rawOutpost = source.getOutpostState
    ? source.getOutpostState()
    : createDefaultOutpostState();
  const rawUnderground = source.getUndergroundState
    ? source.getUndergroundState()
    : createDefaultUndergroundState();
  const rawLaunchPrep = source.getLaunchPrepState
    ? source.getLaunchPrepState()
    : createDefaultLaunchPrepState();
  const rawSpaceflight = source.getSpaceflightState
    ? source.getSpaceflightState()
    : createDefaultSpaceflightState();
  const rawAssistance = source.getAssistanceState
    ? source.getAssistanceState()
    : createDefaultAssistanceState();
  const rawNavigation = source.getNavigationState
    ? source.getNavigationState()
    : createDefaultNavigationState();
  const rawResearch = source.getResearchState
    ? source.getResearchState()
    : createDefaultResearchState();
  const rawStoryCodex = source.getStoryCodexState
    ? source.getStoryCodexState()
    : createDefaultStoryCodexState();
  const rawCreatures = source.getCreatureState
    ? source.getCreatureState()
    : createDefaultCreatureState();

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    metadata: {
      saveId: context.saveId,
      slotId: context.slotId,
      schemaVersion: SAVE_SCHEMA_VERSION,
      gameVersion: GAME_VERSION,
      seed: Math.floor(source.getWorldSeed()),
      createdAt: context.createdAt,
      updatedAt: now,
      revision: Math.max(1, Math.floor(context.revision)),
    },
    player: {
      position: { x: pos.x, y: pos.y, z: pos.z },
      yaw: orient.yaw,
      pitch: orient.pitch,
      bodyYaw: orient.bodyYaw,
      cameraMode: source.getCameraMode(),
      health: Math.max(0, Math.min(health.max, health.current)),
      maxHealth: health.max,
      oxygen: Math.max(0, Math.min(oxygen.max, oxygen.current)),
      maxOxygen: oxygen.max,
      equipment: {
        [EquipmentSlot.OXYGEN_TANK]: equipment[EquipmentSlot.OXYGEN_TANK],
        [EquipmentSlot.SUIT_MOD]: equipment[EquipmentSlot.SUIT_MOD],
      },
      hasMinedOrCraftedComponents: Boolean(
        source.getHasMinedOrCraftedComponents()
      ),
    },
    inventory: {
      version: 1,
      hotbarSize: inv.hotbarSize,
      backpackSize: inv.backpackSize,
      selectedHotbarSlot: inv.selectedHotbarSlot,
      slots: inv.slots.map((s) => ({
        itemId: s.itemId,
        quantity: s.quantity,
      })),
    },
    voxelModifications: mods.map((m) => ({
      wx: m.wx,
      wy: m.wy,
      wz: m.wz,
      blockType: m.blockType,
    })),
    portableLights: lights.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
    spaceship: {
      repairedSystems: [...repairedSystems],
    },
    baseStructures: structures.map((s) => ({
      id: s.id,
      type: s.type,
      origin: { x: s.origin.x, y: s.origin.y, z: s.origin.z },
      rotationQuarterTurns: s.rotationQuarterTurns,
      isPowered: s.isPowered,
    })),
    storageContainers: storages.map((c) => ({
      structureId: c.structureId,
      capacity: c.capacity,
      inventory: {
        version: 1,
        hotbarSize: c.inventory.hotbarSize,
        backpackSize: c.inventory.backpackSize,
        selectedHotbarSlot: c.inventory.selectedHotbarSlot,
        slots: c.inventory.slots.map((s) => ({
          itemId: s.itemId,
          quantity: s.quantity,
        })),
      },
    })),
    story: structuredClone(rawStory),
    outpost: structuredClone(rawOutpost),
    underground: structuredClone(rawUnderground),
    launchPrep: structuredClone(rawLaunchPrep),
    spaceflight: structuredClone(rawSpaceflight),
    assistance: structuredClone(rawAssistance),
    navigation: structuredClone(rawNavigation),
    research: structuredClone(rawResearch),
    storyCodex: structuredClone(rawStoryCodex),
    creatures: structuredClone(rawCreatures),
  };
}

