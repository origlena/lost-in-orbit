import * as THREE from 'three';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { MAX_INTERACTION_DISTANCE, VoxelTargetHit } from '../VoxelRaycast';
import { VoxelBlockType } from '../VoxelTypes';
import { TerrainColumnSample } from '../WorldGenerator';
import {
  IWorldRuntime,
  mapVoxelBlockToSurfaceType,
  SurfaceSample,
  WorldBounds,
  WorldHit,
  WorldObject,
  WorldRaycastOptions,
} from '../runtime/WorldRuntimeTypes';

/**
 * Structural subset of WorldManager required by VoxelWorldAdapter.
 * Allows direct delegation to the real WorldManager in production while keeping
 * unit tests decoupled from WebGL context creation.
 */
export interface VoxelWorldBacking {
  readonly worldGroup: THREE.Group;
  readonly generator: {
    sampleColumn: (wx: number, wz: number) => TerrainColumnSample;
  };
  readonly streamer: {
    preloadAround: (worldX: number, worldZ: number) => string[];
    isChunkLoaded: (cx: number, cz: number) => boolean;
  };
  getSurfaceY: (wx: number, wz: number) => number;
  getBlock: (wx: number, wy: number, wz: number) => VoxelBlockType;
  isSolidAt: (bx: number, by: number, bz: number) => boolean;
  getStaticColliders: () => StaticBoxCollider[];
  getPlayableBounds: () => WorldBounds;
  getMinSafeY: (x: number, z: number) => number;
  getRecoveryPosition: (x: number, z: number) => Vec3;
  raycastTarget: (
    cameraPos: Vec3,
    cameraDir: Vec3,
    playerEyePos: Vec3,
    maxDistance?: number
  ) => VoxelTargetHit | null;
  raycastTerrainDistance: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance: number
  ) => number;
  update: (dt: number) => void;
  dispose: (scene: THREE.Scene) => void;
}

const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

/**
 * Legacy adapter wrapping the existing voxel WorldManager behind `IWorldRuntime`.
 *
 * Known legacy limitation:
 * - Physical voxel chunk unloading is governed by `ChunkStreamer.updateStreaming(playerX, playerZ)`
 *   radius checks; `loadZone`/`unloadZone` therefore track logical runtime zone registrations and
 *   optionally preload around `center`, rather than evicting isolated chunk rectangles independently.
 */
export class VoxelWorldAdapter implements IWorldRuntime {
  public readonly runtimeType = 'voxel' as const;

  private readonly world: VoxelWorldBacking;
  private readonly scene: THREE.Scene;
  private readonly activeZones = new Map<string, Vec3 | null>();
  private readonly worldObjects = new Map<string, WorldObject>();
  private disposed = false;

  constructor(world: VoxelWorldBacking, scene: THREE.Scene) {
    this.world = world;
    this.scene = scene;
  }

  public get isDisposed(): boolean {
    return this.disposed;
  }

  public getLegacyWorld(): VoxelWorldBacking {
    return this.world;
  }

  public getLoadedZones(): ReadonlyArray<string> {
    return Array.from(this.activeZones.keys());
  }

  public loadZone(zoneId: string, center?: Vec3): void {
    if (this.disposed) return;
    this.activeZones.set(zoneId, center ? { ...center } : null);
    if (center) {
      this.world.streamer.preloadAround(center.x, center.z);
    }
  }

  public unloadZone(zoneId: string): void {
    if (this.disposed) return;
    // ChunkStreamer handles radius-based chunk eviction during player streaming updates.
    this.activeZones.delete(zoneId);
  }

  public getSurfaceAt(x: number, z: number): SurfaceSample | null {
    if (this.disposed || !Number.isFinite(x) || !Number.isFinite(z)) {
      return null;
    }
    const wx = Math.floor(x);
    const wz = Math.floor(z);
    const height = this.world.getSurfaceY(wx, wz);
    const surfaceBlockY = Math.max(0, Math.floor(height) - 1);
    const block = this.world.getBlock(wx, surfaceBlockY, wz);
    const column = this.world.generator.sampleColumn(wx, wz);

    return {
      x: wx,
      z: wz,
      height,
      normal: { x: 0, y: 1, z: 0 },
      surfaceType: mapVoxelBlockToSurfaceType(block),
      regionId: column.regionId,
      biomeId: column.regionId,
      isWalkable: true,
      legacyBlockType: block,
    };
  }

  public raycast(
    origin: Vec3,
    direction: Vec3,
    options: WorldRaycastOptions = {}
  ): WorldHit | null {
    if (this.disposed) return null;
    const eye = options.playerEyePos ?? origin;
    const maxDistance = options.maxDistance ?? MAX_INTERACTION_DISTANCE;
    const hit = this.world.raycastTarget(origin, direction, eye, maxDistance);
    if (!hit) return null;

    const dirLen = Math.hypot(direction.x, direction.y, direction.z) || 1;
    const nx = direction.x / dirLen;
    const ny = direction.y / dirLen;
    const nz = direction.z / dirLen;

    return {
      kind: 'voxel',
      point: {
        x: eye.x + nx * hit.distance,
        y: eye.y + ny * hit.distance,
        z: eye.z + nz * hit.distance,
      },
      normal: { ...hit.normal },
      distance: hit.distance,
      surfaceType: mapVoxelBlockToSurfaceType(hit.blockType),
      isProtected: hit.isProtected,
      voxelHit: hit,
    };
  }

  public raycastDistance(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number
  ): number {
    if (this.disposed) return maxDistance;
    _rayOrigin.set(origin.x, origin.y, origin.z);
    _rayDir.set(direction.x, direction.y, direction.z);
    return this.world.raycastTerrainDistance(_rayOrigin, _rayDir, maxDistance);
  }

  public getStaticColliders(): StaticBoxCollider[] {
    if (this.disposed) return [];
    const base = this.world.getStaticColliders();
    if (this.worldObjects.size === 0) {
      return base;
    }
    const extra: StaticBoxCollider[] = [];
    for (const obj of this.worldObjects.values()) {
      if (obj.colliders && obj.colliders.length > 0) {
        extra.push(...obj.colliders);
      }
    }
    return extra.length > 0 ? [...base, ...extra] : base;
  }

  public isSolidAt(bx: number, by: number, bz: number): boolean {
    if (this.disposed) return false;
    return this.world.isSolidAt(bx, by, bz);
  }

  public getPlayableBounds(): WorldBounds {
    return this.world.getPlayableBounds();
  }

  public getMinSafeY(x: number, z: number): number {
    return this.world.getMinSafeY(x, z);
  }

  public getRecoveryPosition(x: number, z: number): Vec3 {
    return this.world.getRecoveryPosition(x, z);
  }

  public addWorldObject(object: WorldObject): void {
    if (this.disposed) return;
    if (this.worldObjects.has(object.id)) {
      this.removeWorldObject(object.id);
    }
    this.worldObjects.set(object.id, object);
    this.world.worldGroup.add(object.object3D);
  }

  public removeWorldObject(id: string): boolean {
    const existing = this.worldObjects.get(id);
    if (!existing) return false;
    this.world.worldGroup.remove(existing.object3D);
    this.worldObjects.delete(id);
    return true;
  }

  public getWorldObjects(): ReadonlyArray<WorldObject> {
    return Array.from(this.worldObjects.values());
  }

  public update(deltaTime: number): void {
    if (this.disposed) return;
    this.world.update(deltaTime);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const obj of this.worldObjects.values()) {
      this.world.worldGroup.remove(obj.object3D);
    }
    this.worldObjects.clear();
    this.activeZones.clear();
    this.world.dispose(this.scene);
  }
}
