import { CameraMode, Vec3 } from '../../engine/types';
import { PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../../player/VoxelPhysics';
import { StaticBoxCollider } from '../../world/LandingPodProp';
import { VoxelModificationRecord } from '../../world/VoxelModificationStore';
import { CHUNK_HEIGHT } from '../../world/VoxelTypes';
import { SerializedInventory } from '../inventory/ItemTypes';
import { SerializedLaunchPrepState } from '../launch/LaunchPrepTypes';
import { SerializedOutpostState } from '../outpost/OutpostTypes';
import { ShipSystemId } from '../ship/ShipTypes';
import { SerializedSpaceflightState } from '../spaceflight/SpaceflightTypes';
import { SerializedStoryState } from '../story/StoryTypes';
import { SerializedStoryCodexState } from '../story/StoryCodex';
import { EquipmentSnapshot } from '../survival/EquipmentSystem';
import {
  SerializedUndergroundState,
  SUBGLACIAL_FLOOR_Y,
} from '../underground/UndergroundTypes';
import { SerializedAssistanceState } from '../assistance/AssistanceTypes';
import { SerializedNavigationState } from '../navigation/NavigationTypes';
import { SerializedResearchState } from '../research/ResearchTypes';
import { SerializedCreatureState } from '../creatures/CreatureTypes';
import {
  SaveGame,
  SerializedBaseStructure,
  SerializedStorageContainer,
} from './PersistenceTypes';
import { validateSaveGameV8 } from './SaveValidator';

export interface SaveRestoreTargets {
  clearTransientState: () => void;
  reconstructWorld: (
    seed: number,
    modifications: ReadonlyArray<VoxelModificationRecord>,
    preloadPoints: ReadonlyArray<Vec3>,
    portableLights: ReadonlyArray<Vec3>
  ) => void;
  isChunkLoaded: (cx: number, cz: number) => boolean;
  isSolidAt: (bx: number, by: number, bz: number) => boolean;
  getSurfaceY: (wx: number, wz: number) => number;
  getStaticColliders: () => StaticBoxCollider[];
  isContinuousTerrain?: boolean;
  shouldSuppressSurfaceCollision?: (x: number, y: number, z: number) => boolean;
  restoreBaseStructures: (
    structures: ReadonlyArray<SerializedBaseStructure>,
    storages: ReadonlyArray<SerializedStorageContainer>,
    isChunkLoaded: (cx: number, cz: number) => boolean
  ) => void;
  restoreShipRepairs: (repairedSystems: ReadonlyArray<ShipSystemId>) => void;
  restorePlayerInventory: (inventory: SerializedInventory) => boolean;
  restoreEquipmentAndVitals: (params: {
    equipment: EquipmentSnapshot;
    health: number;
    maxHealth: number;
    oxygen: number;
    maxOxygen: number;
    playerPosition: Vec3;
  }) => void;
  syncBaseVisualsAndPower: () => void;
  restorePlayerAndCamera: (params: {
    position: Vec3;
    yaw: number;
    pitch: number;
    bodyYaw: number;
    cameraMode: CameraMode;
  }) => void;
  restoreStoryState?: (story: SerializedStoryState) => void;
  restoreOutpostState?: (outpost: SerializedOutpostState) => void;
  restoreUndergroundState?: (underground: SerializedUndergroundState) => void;
  restoreLaunchPrepState?: (launchPrep: SerializedLaunchPrepState) => void;
  restoreSpaceflightState?: (spaceflight: SerializedSpaceflightState) => void;
  restoreAssistanceState?: (assistance: SerializedAssistanceState) => void;
  restoreNavigationState?: (navigation: SerializedNavigationState) => void;
  restoreResearchState?: (research: SerializedResearchState) => void;
  restoreStoryCodexState?: (storyCodex: SerializedStoryCodexState) => void;
  restoreCreatureState?: (creatures: SerializedCreatureState) => void;
  syncProgressionAndHud: (hasMinedOrCraftedComponents: boolean) => void;
}

export interface RestoreExecutionResult {
  ok: boolean;
  safeSpawnFallbackUsed: boolean;
  restoredPosition: Vec3;
  errors: string[];
}

export type RestoreProgressCallback = (progress: number, stage: string) => void;

function aabbOverlapsCollider(
  pos: Vec3,
  collider: StaticBoxCollider
): boolean {
  const eps = 0.02;
  const minX = pos.x - PLAYER_HALF_WIDTH + eps;
  const maxX = pos.x + PLAYER_HALF_WIDTH - eps;
  const minY = pos.y + eps;
  const maxY = pos.y + PLAYER_HEIGHT - eps;
  const minZ = pos.z - PLAYER_HALF_WIDTH + eps;
  const maxZ = pos.z + PLAYER_HALF_WIDTH - eps;
  return (
    maxX > collider.minX &&
    minX < collider.maxX &&
    maxY > collider.minY &&
    minY < collider.maxY &&
    maxZ > collider.minZ &&
    minZ < collider.maxZ
  );
}

function isPositionFreeOfTerrain(
  pos: Vec3,
  isSolidAt: (bx: number, by: number, bz: number) => boolean
): boolean {
  const eps = 0.02;
  const minX = Math.floor(pos.x - PLAYER_HALF_WIDTH + eps);
  const maxX = Math.floor(pos.x + PLAYER_HALF_WIDTH - eps);
  const minY = Math.floor(pos.y + eps);
  const maxY = Math.floor(pos.y + PLAYER_HEIGHT - eps);
  const minZ = Math.floor(pos.z - PLAYER_HALF_WIDTH + eps);
  const maxZ = Math.floor(pos.z + PLAYER_HALF_WIDTH - eps);

  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        if (isSolidAt(x, y, z)) {
          return false;
        }
      }
    }
  }
  return true;
}

/**
 * Validates whether a saved player coordinate is safe (finite, within vertical bounds,
 * unobstructed by solid voxels or structure/ship colliders). Falls back safely near
 * the Landing Pod without deleting or resetting any world/inventory progress.
 */
export function resolveSafePlayerPosition(
  savedPos: Vec3,
  query: Pick<
    SaveRestoreTargets,
    | 'isSolidAt'
    | 'getSurfaceY'
    | 'getStaticColliders'
    | 'isContinuousTerrain'
    | 'shouldSuppressSurfaceCollision'
  >,
  inSpaceflight = false
): { position: Vec3; fallbackUsed: boolean } {
  const inSurfaceBounds =
    savedPos.y >= 1 && savedPos.y <= CHUNK_HEIGHT - 2;
  const inSubglacialBounds =
    savedPos.y >= SUBGLACIAL_FLOOR_Y - 1 &&
    savedPos.y < 5.5 &&
    savedPos.x >= -10 &&
    savedPos.x <= 36 &&
    savedPos.z >= -172 &&
    savedPos.z <= -78;
  const inFrozenCaveBounds =
    savedPos.x >= -124 &&
    savedPos.x <= -48 &&
    savedPos.z >= 4 &&
    savedPos.z <= 42 &&
    savedPos.y >= -6.0 &&
    savedPos.y <= 8.0;
  const inSpacecraftCabinBounds =
    inSpaceflight &&
    savedPos.y >= -0.2 &&
    savedPos.y <= 3.5 &&
    Math.abs(savedPos.x) <= 4.2 &&
    savedPos.z >= -7.0 &&
    savedPos.z <= 4.8;

  const validBounds =
    Number.isFinite(savedPos.x) &&
    Number.isFinite(savedPos.y) &&
    Number.isFinite(savedPos.z) &&
    Math.abs(savedPos.x) < 1_000_000 &&
    Math.abs(savedPos.z) < 1_000_000 &&
    (inSpacecraftCabinBounds || inSurfaceBounds || inSubglacialBounds || inFrozenCaveBounds);

  const isTerrainClearForPos = (candidate: Vec3): boolean => {
    if (inSpacecraftCabinBounds) return true;
    if (query.isContinuousTerrain) {
      if (query.shouldSuppressSurfaceCollision?.(candidate.x, candidate.y, candidate.z)) {
        return true;
      }
      const groundH = query.getSurfaceY(candidate.x, candidate.z);
      return Number.isFinite(groundH) && candidate.y >= groundH - 0.22;
    }
    return isPositionFreeOfTerrain(candidate, query.isSolidAt);
  };

  if (validBounds) {
    const colliders = query.getStaticColliders();
    const clearOfTerrain = isTerrainClearForPos(savedPos);
    const clearOfColliders = !colliders.some((c) =>
      aabbOverlapsCollider(savedPos, c)
    );
    if (clearOfTerrain && clearOfColliders) {
      return {
        position: { x: savedPos.x, y: savedPos.y, z: savedPos.z },
        fallbackUsed: false,
      };
    }

    // Try nudging up slightly (up to +2m) if player stood on a newly settled continuous terrain or floor
    for (let lift = 0.25; lift <= 2.0; lift += 0.25) {
      const candidate: Vec3 = {
        x: savedPos.x,
        y: savedPos.y + lift,
        z: savedPos.z,
      };
      if (
        candidate.y <= CHUNK_HEIGHT - 2 &&
        isTerrainClearForPos(candidate) &&
        !colliders.some((c) => aabbOverlapsCollider(candidate, c))
      ) {
        return { position: candidate, fallbackUsed: false };
      }
    }
  }

  if (inSpaceflight) {
    return {
      position: { x: 0, y: 0.05, z: 0.2 },
      fallbackUsed: true,
    };
  }

  // Fallback safely near the Landing Pod spawn pad while preserving all saved progress
  const fallbackX = 0.5;
  const fallbackZ = 1.5;
  const fallbackY = Math.max(1, query.getSurfaceY(0, 1));
  return {
    position: { x: fallbackX, y: fallbackY, z: fallbackZ },
    fallbackUsed: true,
  };
}

/**
 * Executes the deterministic Phase 4 world restoration sequence in strict dependency order:
 * 1. Validate save integrity
 * 2. Clear transient modals/previews/targets
 * 3. Reconstruct deterministic terrain from seed & apply sparse voxel modifications once
 * 4. Restore base structures (with preserved IDs) & Storage Container inventories
 * 5. Restore spacecraft repairs, safe zone, and visual state
 * 6. Sync base colliders, PowerGrid, and Habitat safe zones
 * 7. Restore player inventory & hotbar selection
 * 8. Validate safe player spawn position (fallback near Landing Pod if obstructed)
 * 9. Restore equipment, vitals (clamped against equipment stats), player transform, camera mode
 * 10. Restore progression milestones and synchronize HUD state
 */
export function restoreWorldFromSave(
  save: SaveGame,
  targets: SaveRestoreTargets,
  onProgress?: RestoreProgressCallback
): RestoreExecutionResult {
  onProgress?.(0.15, 'Validating save integrity...');
  const validation = validateSaveGameV8(save);
  if (!validation.valid) {
    return {
      ok: false,
      safeSpawnFallbackUsed: false,
      restoredPosition: { x: 0.5, y: 6, z: 1.5 },
      errors: validation.errors,
    };
  }

  onProgress?.(0.25, 'Clearing previous session state...');
  targets.clearTransientState();

  onProgress?.(0.45, 'Reconstructing exoplanet terrain & voxel edits...');
  targets.reconstructWorld(
    save.metadata.seed,
    save.voxelModifications,
    [save.player.position],
    save.portableLights
  );

  onProgress?.(0.62, 'Rebuilding base structures & cargo containers...');
  let structuresToRestore = save.baseStructures;
  if (
    targets.isContinuousTerrain &&
    save.voxelModifications.length > 0 &&
    save.baseStructures.length > 0
  ) {
    const floorOrigins = save.baseStructures.filter((s) => s.type === 'base_floor');
    structuresToRestore = save.baseStructures.map((s) => {
      const groundH = Math.round(
        targets.getSurfaceY(s.origin.x + 0.5, s.origin.z + 0.5) * 100
      ) / 100;
      let nextY = groundH;
      if (s.type !== 'base_floor') {
        const supportFloor = floorOrigins.find(
          (f) =>
            s.origin.x >= f.origin.x &&
            s.origin.x < f.origin.x + 2 &&
            s.origin.z >= f.origin.z &&
            s.origin.z < f.origin.z + 2 &&
            Math.abs(s.origin.y - (f.origin.y + 1)) <= 0.35
        );
        if (supportFloor) {
          const supportY = Math.round(
            targets.getSurfaceY(supportFloor.origin.x + 0.5, supportFloor.origin.z + 0.5) *
              100
          ) / 100;
          nextY = Math.round((supportY + 0.22) * 100) / 100;
        }
      }
      return {
        ...s,
        origin: { x: s.origin.x, y: nextY, z: s.origin.z },
      };
    });
  }
  targets.restoreBaseStructures(
    structuresToRestore,
    save.storageContainers,
    targets.isChunkLoaded
  );

  onProgress?.(0.74, 'Restoring spacecraft, Outpost-04 & Sub-Glacial telemetry...');
  targets.restoreShipRepairs(save.spaceship.repairedSystems);
  targets.restoreOutpostState?.(save.outpost);
  targets.restoreUndergroundState?.(save.underground);
  targets.restoreLaunchPrepState?.(save.launchPrep);

  // Sync base structure meshes, colliders, PowerGrid, and Habitat safe zones before player placement
  onProgress?.(0.82, 'Recalculating base power grid & safe zones...');
  targets.syncBaseVisualsAndPower();

  // Restore Chapter 5 spaceflight mode after base sync so spaceflight colliders/bounds take effect when inSpaceflight === true
  targets.restoreSpaceflightState?.(save.spaceflight);

  onProgress?.(0.88, 'Restoring inventory & survival equipment...');
  const invRestored = targets.restorePlayerInventory(save.inventory);
  if (!invRestored) {
    return {
      ok: false,
      safeSpawnFallbackUsed: false,
      restoredPosition: { x: 0.5, y: 6, z: 1.5 },
      errors: ['Failed to deserialize player inventory'],
    };
  }

  // Validate safe spawn against freshly rebuilt terrain + spacecraft + base or spaceflight cabin colliders
  const safeSpawn = resolveSafePlayerPosition(
    save.player.position,
    targets,
    Boolean(save.spaceflight?.inSpaceflight)
  );

  // Ensure survival vitals are restored cleanly (revive minimal alive health if saved at 0)
  const safeHealth = save.player.health > 0 ? save.player.health : save.player.maxHealth;

  targets.restoreEquipmentAndVitals({
    equipment: save.player.equipment,
    health: safeHealth,
    maxHealth: save.player.maxHealth,
    oxygen: save.player.oxygen,
    maxOxygen: save.player.maxOxygen,
    playerPosition: safeSpawn.position,
  });

  onProgress?.(0.95, 'Positioning astronaut & orbital camera...');
  targets.restorePlayerAndCamera({
    position: safeSpawn.position,
    yaw: save.player.yaw,
    pitch: save.player.pitch,
    bodyYaw: save.player.bodyYaw,
    cameraMode: save.player.cameraMode,
  });

  onProgress?.(0.97, 'Restoring mission logs & story state...');
  targets.restoreStoryState?.(save.story);
  if (save.assistance) {
    targets.restoreAssistanceState?.(save.assistance);
  }
  if (save.navigation) {
    targets.restoreNavigationState?.(save.navigation);
  }
  if (save.research) {
    targets.restoreResearchState?.(save.research);
  }
  if (save.storyCodex) {
    targets.restoreStoryCodexState?.(save.storyCodex);
  }
  if (save.creatures) {
    targets.restoreCreatureState?.(save.creatures);
  }

  onProgress?.(1.0, 'Synchronizing mission objectives...');
  targets.syncProgressionAndHud(save.player.hasMinedOrCraftedComponents);

  return {
    ok: true,
    safeSpawnFallbackUsed: safeSpawn.fallbackUsed,
    restoredPosition: safeSpawn.position,
    errors: [],
  };
}
