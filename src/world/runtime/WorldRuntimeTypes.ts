import * as THREE from 'three';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { TerrainSurfaceQuery, WorldCollisionQuery } from '../../player/VoxelPhysics';
import { TerrainPhysicsConfig } from '../terrain/TerrainPhysics';
import { VoxelTargetHit } from '../VoxelRaycast';
import { VoxelBlockType } from '../VoxelTypes';

export type WorldRuntimeType = 'voxel' | 'terrain';

export type WorldSurfaceType =
  | 'regolith'
  | 'basalt'
  | 'obsidian'
  | 'crystal'
  | 'crater_dust'
  | 'alloy'
  | 'ice'
  | 'unknown';

export interface SurfaceSample {
  x: number;
  z: number;
  height: number;
  normal: Vec3;
  surfaceType: WorldSurfaceType;
  biomeId?: string;
  regionId?: string;
  isWalkable: boolean;
  /** Populated only when backed by the legacy voxel world runtime. */
  legacyBlockType?: VoxelBlockType;
}

export type WorldHitKind = 'terrain' | 'voxel' | 'prop' | 'structure' | 'unknown';

export interface WorldHit {
  kind: WorldHitKind;
  point: Vec3;
  normal: Vec3;
  distance: number;
  surfaceType: WorldSurfaceType;
  entityId?: string;
  isProtected: boolean;
  /** Optional legacy voxel raycast hit when produced by VoxelWorldAdapter. */
  voxelHit?: VoxelTargetHit;
}

export interface WorldObject {
  id: string;
  kind: 'prop' | 'landmark' | 'structure' | 'resource_node' | 'custom';
  object3D: THREE.Object3D;
  colliders?: StaticBoxCollider[];
  protectedBounds?: StaticBoxCollider;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldRaycastOptions {
  playerEyePos?: Vec3;
  maxDistance?: number;
  includeProps?: boolean;
}

export interface WorldRuntimeConfig {
  activeRuntime: WorldRuntimeType;
  enableTerrainPrototype: boolean;
  enableLegacyVoxelFallback: boolean;
}

export const DEFAULT_WORLD_RUNTIME_CONFIG: Readonly<WorldRuntimeConfig> = {
  activeRuntime: 'terrain',
  enableTerrainPrototype: true,
  enableLegacyVoxelFallback: true,
};

export function mapVoxelBlockToSurfaceType(
  blockType: VoxelBlockType
): WorldSurfaceType {
  switch (blockType) {
    case VoxelBlockType.REGOLITH:
      return 'regolith';
    case VoxelBlockType.BASALT:
      return 'basalt';
    case VoxelBlockType.OBSIDIAN:
      return 'obsidian';
    case VoxelBlockType.CRYSTAL_ORE:
      return 'crystal';
    case VoxelBlockType.CRATER_DUST:
      return 'crater_dust';
    case VoxelBlockType.ALLOY_PLATE:
      return 'alloy';
    default:
      return 'unknown';
  }
}

/**
 * Renderer-independent contract separating gameplay/simulation queries from
 * how terrain, landmarks, and colliders are stored or rendered (voxel chunks vs
 * future continuous heightfields and GLB props).
 */
export interface IWorldRuntime extends WorldCollisionQuery {
  readonly runtimeType: WorldRuntimeType;
  readonly isDisposed: boolean;

  initialize?(): void | Promise<void>;
  loadZone(zoneId: string, center?: Vec3): void;
  unloadZone(zoneId: string): void;
  getSurfaceAt(x: number, z: number): SurfaceSample | null;
  getSurfaceHeightAt?(x: number, z: number): number | null;
  getTerrainSurfaceAt?(
    x: number,
    z: number,
    out?: TerrainSurfaceQuery
  ): TerrainSurfaceQuery;
  getTerrainPhysicsConfig?(): Readonly<TerrainPhysicsConfig>;
  raycast(
    origin: Vec3,
    direction: Vec3,
    options?: WorldRaycastOptions
  ): WorldHit | null;
  raycastDistance(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number
  ): number;
  getStaticColliders(): StaticBoxCollider[];
  isSolidAt(bx: number, by: number, bz: number): boolean;
  getPlayableBounds(): WorldBounds;
  getMinSafeY(x: number, z: number): number;
  getRecoveryPosition(x: number, z: number): Vec3;
  addWorldObject(object: WorldObject): void;
  removeWorldObject(id: string): boolean;
  getWorldObjects(): ReadonlyArray<WorldObject>;
  update(deltaTime: number, playerPosition?: Vec3): void;
  dispose(): void;
}
