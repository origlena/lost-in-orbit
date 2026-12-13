import * as THREE from 'three';
import { AssetManager } from '../../assets/AssetManager';
import { AssetQualityProfile } from '../../assets/AssetQualityProfile';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { EnvironmentAssetManager } from '../environment/EnvironmentAssetManager';
import {
  BasePlacementValidation,
  PlacedBaseStructure,
} from '../../gameplay/base/BaseTypes';
import { LaunchPrepVisualState } from '../../gameplay/launch/LaunchPrepTypes';
import {
  OUTPOST_ANCHOR_XZ,
  OUTPOST_PLATEAU_HEIGHT,
  SerializedOutpostState,
} from '../../gameplay/outpost/OutpostTypes';
import { ShipVisualState } from '../../gameplay/ship/ShipTypes';
import {
  SerializedUndergroundState,
  SHAFT_BOUNDS,
  SUBGLACIAL_FLOOR_Y,
  SUBGLACIAL_SURFACE_Y,
} from '../../gameplay/underground/UndergroundTypes';
import { TerrainSurfaceQuery } from '../../player/VoxelPhysics';
import { BaseStructureRenderer } from '../BaseStructureRenderer';
import { DamagedSpacecraftProp } from '../DamagedSpacecraftProp';
import { LandingPodProp } from '../LandingPodProp';
import { PlacementPreviewProp } from '../PlacementPreviewProp';
import {
  ResourceHarvestResult,
  ResourceNodeHit,
  ResourceNodeManager,
} from '../resources/ResourceNodeManager';
import {
  IWorldRuntime,
  mapVoxelBlockToSurfaceType,
  SurfaceSample,
  WorldBounds,
  WorldHit,
  WorldObject,
  WorldRaycastOptions,
} from '../runtime/WorldRuntimeTypes';
import { SilentOutpostProp } from '../SilentOutpostProp';
import { SubglacialComplexProp } from '../SubglacialComplexProp';
import { TerrainChunkManager } from './chunks/TerrainChunkManager';
import {
  TerrainChunkConfigInput,
  TerrainDebugChunksInfo,
} from './chunks/TerrainChunkTypes';
import { TerrainStreamingConfigInput } from './chunks/TerrainStreamingConfig';
import { TerrainStreamingStats } from './chunks/TerrainStreamingStats';
import { Nova7LandmarkInteractable } from './Nova7LandmarksProp';
import {
  buildSubglacialCavern,
  SubglacialCavernHandle,
} from './SubglacialCavernBuilder';
import { classifyNova7Biome } from './TerrainBiomeSystem';
import { TerrainPrototypeConfig } from './TerrainConfig';
import { TerrainSurfaceQueryResult } from './TerrainGenerator';
import {
  classifyTerrainSlope,
  normalizeTerrainPhysicsConfig,
  TerrainPhysicsConfig,
} from './TerrainPhysics';
import {
  createTerrainPrototypeScene,
  TerrainPrototypeSceneHandle,
} from './TerrainPrototypeScene';

export interface TerrainWorldRuntimeOptions {
  terrainConfig?: Partial<TerrainPrototypeConfig>;
  chunkConfig?: TerrainChunkConfigInput;
  streamingConfig?: TerrainStreamingConfigInput;
  physicsConfig?: Partial<TerrainPhysicsConfig>;
  enableShadows?: boolean;
  debugChunks?: boolean;
  debugLOD?: boolean;
  debugStreaming?: boolean;
  assetManager?: AssetManager;
  qualityProfile?: AssetQualityProfile;
  hardwareMaxAnisotropy?: number;
}

/**
 * Primary NOVA-7 continuous non-voxel 3D world runtime implementing IWorldRuntime.
 * Hosts:
 * - Deterministic dynamic streaming & multi-LOD seamless multi-biome terrain chunks
 * - Atmospheric SkyEnvironment + cryo particles + NOVA-7 surface facilities
 * - Enclosed 3D Frozen Caves, Crystal Network, Ancient Chamber & Outpost-04 Subglacial Complex
 * - Harvestable 3D resource nodes + campaign props (Landing Pod, Spacecraft, Outpost, Base Structures)
 */
export class TerrainWorldRuntime implements IWorldRuntime {
  public readonly runtimeType = 'terrain' as const;

  private readonly scene: THREE.Scene;
  private readonly enableShadows: boolean;
  private readonly chunkConfig: TerrainChunkConfigInput;
  private readonly streamingConfig?: TerrainStreamingConfigInput;
  private readonly physicsConfig: TerrainPhysicsConfig;
  private readonly debugChunksDefault: boolean;
  private readonly debugLODDefault: boolean;
  private readonly debugStreamingDefault: boolean;
  private readonly assetManager: AssetManager | null;
  private readonly initialQualityProfile: AssetQualityProfile;
  private readonly hardwareMaxAnisotropy: number;
  private readonly worldObjects = new Map<string, WorldObject>();
  private readonly activeZones = new Map<string, Vec3 | null>();
  private readonly scratchSurfaceResult: TerrainSurfaceQueryResult = {
    inBounds: false,
    height: null,
    normal: { x: 0, y: 1, z: 0 },
    slopeY: 1,
  };

  private chunkManager: TerrainChunkManager | null = null;
  private sceneHandle: TerrainPrototypeSceneHandle | null = null;
  private cavernHandle: SubglacialCavernHandle | null = null;
  private resourceNodes: ResourceNodeManager | null = null;
  private environmentAssets: EnvironmentAssetManager | null = null;

  // Mounted campaign props (active on full NOVA-7 world scale)
  private campaignGroup: THREE.Group | null = null;
  private landingPod: LandingPodProp | null = null;
  private spacecraft: DamagedSpacecraftProp | null = null;
  private silentOutpost: SilentOutpostProp | null = null;
  private subglacialComplex: SubglacialComplexProp | null = null;
  private baseRenderer: BaseStructureRenderer | null = null;
  private placementPreview: PlacementPreviewProp | null = null;

  private readonly portableLights: Array<{ group: THREE.Group; position: Vec3 }> = [];
  private beaconBaseGeo: THREE.CylinderGeometry | null = null;
  private beaconLampGeo: THREE.OctahedronGeometry | null = null;
  private beaconBaseMat: THREE.MeshStandardMaterial | null = null;
  private beaconLampMat: THREE.MeshStandardMaterial | null = null;

  private dynamicOutpostColliders: StaticBoxCollider[] = [];
  private dynamicUndergroundColliders: StaticBoxCollider[] = [];
  private dynamicBaseColliders: StaticBoxCollider[] = [];
  private outpostProtectionBounds: StaticBoxCollider | null = null;
  private minSafeYProvider: ((x: number, z: number) => number) | null = null;
  private recoveryPositionProvider: ((x: number, z: number) => Vec3) | null = null;

  private spaceflightMode = false;
  private spaceflightCabinColliders: StaticBoxCollider[] = [];
  private undergroundAtmosphereActive = false;
  private seededShift = 0;
  private cameraForwardX = 0;
  private cameraForwardZ = -1;

  private initialized = false;
  private disposed = false;

  constructor(
    scene: THREE.Scene,
    options: TerrainWorldRuntimeOptions = {}
  ) {
    this.scene = scene;
    this.enableShadows = options.enableShadows ?? false;
    this.chunkConfig = {
      ...options.chunkConfig,
      terrainConfig: {
        ...options.terrainConfig,
        ...options.chunkConfig?.terrainConfig,
      },
    };
    this.streamingConfig = options.streamingConfig;
    this.physicsConfig = normalizeTerrainPhysicsConfig(options.physicsConfig);
    this.debugChunksDefault = Boolean(options.debugChunks);
    this.debugLODDefault = Boolean(options.debugLOD);
    this.debugStreamingDefault = Boolean(options.debugStreaming);
    this.assetManager = options.assetManager ?? null;
    this.initialQualityProfile =
      options.qualityProfile ??
      options.assetManager?.getQualityProfile() ??
      'BALANCED';
    this.hardwareMaxAnisotropy = Math.max(
      1,
      options.hardwareMaxAnisotropy ?? 4
    );
  }

  public get isDisposed(): boolean {
    return this.disposed;
  }

  public getChunkManager(): TerrainChunkManager | null {
    return this.chunkManager;
  }

  public getTerrainPhysicsConfig(): Readonly<TerrainPhysicsConfig> {
    return this.physicsConfig;
  }

  public getSeed(): number {
    if (this.seededShift) return this.seededShift;
    return this.chunkManager?.config.terrainConfig.seed ?? 44209;
  }

  public getResourceNodeManager(): ResourceNodeManager | null {
    return this.resourceNodes;
  }

  public getCavernHandle(): SubglacialCavernHandle | null {
    return this.cavernHandle;
  }

  public getSpacecraftProp(): DamagedSpacecraftProp | null {
    return this.spacecraft;
  }

  public setDebugChunksEnabled(enabled: boolean): void {
    this.chunkManager?.setDebugChunksEnabled(enabled);
  }

  public setDebugLODEnabled(enabled: boolean): void {
    this.chunkManager?.setDebugLODEnabled(enabled);
  }

  public setDebugStreamingEnabled(enabled: boolean): void {
    this.chunkManager?.setDebugStreamingEnabled(enabled);
  }

  public getDebugChunksInfo(): TerrainDebugChunksInfo | null {
    return this.chunkManager ? this.chunkManager.getDebugInfo() : null;
  }

  public getStreamingStats(): TerrainStreamingStats | null {
    return this.chunkManager ? this.chunkManager.getStreamingStats() : null;
  }

  public setStreamingCameraForward(fx: number, fz: number): void {
    if (Number.isFinite(fx) && Number.isFinite(fz)) {
      this.cameraForwardX = fx;
      this.cameraForwardZ = fz;
    }
  }

  public beginPhysicsCriticalSection(): void {
    this.chunkManager?.beginPhysicsCriticalSection();
  }

  public endPhysicsCriticalSection(): void {
    this.chunkManager?.endPhysicsCriticalSection();
  }

  public setCryoParticleScale(scale: number): void {
    this.sceneHandle?.setCryoParticleScale(scale);
  }

  public getEnvironmentAssetManager(): EnvironmentAssetManager | null {
    return this.environmentAssets;
  }

  public setEnvironmentQualityProfile(
    profile: AssetQualityProfile,
    hardwareMaxAnisotropy?: number
  ): void {
    this.environmentAssets?.setQualityProfile(profile, hardwareMaxAnisotropy);
  }

  public initialize(): void {
    if (this.disposed) {
      throw new Error('Cannot initialize a disposed TerrainWorldRuntime.');
    }
    if (this.initialized) return;

    this.chunkManager = new TerrainChunkManager({
      chunkConfig: this.chunkConfig,
      streamingConfig: this.streamingConfig,
      enableShadows: this.enableShadows,
      debugChunks: this.debugChunksDefault,
      debugLOD: this.debugLODDefault,
      debugStreaming: this.debugStreamingDefault,
    });
    this.chunkManager.initialize();
    this.sceneHandle = createTerrainPrototypeScene(
      this.scene,
      this.chunkManager,
      this.enableShadows
    );

    const isFullScaleWorld = this.chunkManager.config.chunkWidth >= 100;

    if (isFullScaleWorld) {
      this.campaignGroup = new THREE.Group();
      this.campaignGroup.name = 'nova7_nonvoxel_campaign_props';
      this.sceneHandle.group.add(this.campaignGroup);

      // 1. Emergency Landing Pod at (0.5, surface, -7.5)
      const podX = 0.5;
      const podZ = -7.5;
      const podGroundY = this.getSurfaceHeightAt(podX, podZ) ?? 6.0;
      this.landingPod = new LandingPodProp(podX, podGroundY, podZ, this.enableShadows);
      this.campaignGroup.add(this.landingPod.group);

      // 2. Damaged Aethelgard-IV Spacecraft at (10.5, surface, -17.5)
      const shipX = 10.5;
      const shipZ = -17.5;
      const shipGroundY = this.getSurfaceHeightAt(shipX, shipZ) ?? 6.0;
      this.spacecraft = new DamagedSpacecraftProp(
        shipX,
        shipGroundY,
        shipZ,
        this.enableShadows
      );
      this.campaignGroup.add(this.spacecraft.group);

      // 3. Chapter 2 Silent Outpost-04 on flat northern plateau (16, 7, -82)
      const outpostY =
        this.getSurfaceHeightAt(OUTPOST_ANCHOR_XZ.x, OUTPOST_ANCHOR_XZ.z) ??
        OUTPOST_PLATEAU_HEIGHT;
      this.silentOutpost = new SilentOutpostProp(
        OUTPOST_ANCHOR_XZ.x,
        outpostY,
        OUTPOST_ANCHOR_XZ.z,
        this.enableShadows
      );
      this.campaignGroup.add(this.silentOutpost.group);

      // 4. Chapter 3 Subglacial Complex beneath Outpost-04
      this.subglacialComplex = new SubglacialComplexProp(this.enableShadows);
      this.campaignGroup.add(this.subglacialComplex.group);

      // 5. Enclosed 3D Frozen Caves -> Crystal Network -> Ancient Chamber
      const portalGroundY = this.getSurfaceHeightAt(-56, 22) ?? 4.6;
      this.cavernHandle = buildSubglacialCavern(portalGroundY, this.enableShadows);
      this.campaignGroup.add(this.cavernHandle.group);

      // 6. Player Base Structure Renderer & Holographic Placement Preview
      this.baseRenderer = new BaseStructureRenderer(this.enableShadows);
      this.campaignGroup.add(this.baseRenderer.group);
      this.placementPreview = new PlacementPreviewProp(this.scene);

      // 7. Portable Lights shared assets
      this.beaconBaseGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.26, 8);
      this.beaconLampGeo = new THREE.OctahedronGeometry(0.16, 0);
      this.beaconBaseMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.4,
        metalness: 0.75,
      });
      this.beaconLampMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: new THREE.Color(0xf59e0b),
        emissiveIntensity: 2.2,
        roughness: 0.15,
        metalness: 0.1,
      });
    }

    // Mount 3D Harvestable Resource Nodes (full set on NOVA-7 world, small ring on compact test tiles)
    this.resourceNodes = new ResourceNodeManager(
      (x, z) => this.getSurfaceHeightAt(x, z),
      this.enableShadows,
      !isFullScaleWorld
    );
    this.sceneHandle.group.add(this.resourceNodes.group);

    // Mount Stage 2.0C.4.1 Modular GLB Environment Asset System when AssetManager is provided
    if (this.assetManager && isFullScaleWorld) {
      this.environmentAssets = new EnvironmentAssetManager(this.assetManager, {
        enableShadows: this.enableShadows,
        qualityProfile: this.initialQualityProfile,
        hardwareMaxAnisotropy: this.hardwareMaxAnisotropy,
      });
      this.environmentAssets.attachToTerrain(
        this.sceneHandle.group,
        this.chunkManager
      );
    }

    this.initialized = true;
  }

  public loadZone(zoneId: string, center?: Vec3): void {
    if (this.disposed) return;
    this.activeZones.set(zoneId, center ? { ...center } : null);
  }

  public unloadZone(zoneId: string): void {
    if (this.disposed) return;
    this.activeZones.delete(zoneId);
  }

  public getLoadedZones(): ReadonlyArray<string> {
    return Array.from(this.activeZones.keys());
  }

  public getSurfaceHeightAt(x: number, z: number): number | null {
    if (this.disposed || !this.chunkManager) return null;
    const sample = this.chunkManager.sampleSurface(
      x,
      z,
      this.scratchSurfaceResult
    );
    return sample.inBounds ? sample.height : null;
  }

  public getTerrainSurfaceAt(
    x: number,
    z: number,
    out?: TerrainSurfaceQuery
  ): TerrainSurfaceQuery {
    const target = out ?? {
      inBounds: false,
      height: null,
      normal: { x: 0, y: 1, z: 0 },
    };
    if (this.disposed || !this.chunkManager) {
      target.inBounds = false;
      target.height = null;
      target.normal.x = 0;
      target.normal.y = 1;
      target.normal.z = 0;
      return target;
    }
    const sample = this.chunkManager.sampleSurface(
      x,
      z,
      this.scratchSurfaceResult
    );
    target.inBounds = sample.inBounds;
    target.height = sample.height;
    target.normal.x = sample.normal.x;
    target.normal.y = sample.normal.y;
    target.normal.z = sample.normal.z;
    return target;
  }

  public getSurfaceAt(x: number, z: number): SurfaceSample | null {
    if (this.disposed || !this.chunkManager) return null;
    const res = this.chunkManager.sampleSurface(x, z);
    if (!res.inBounds || res.height === null) {
      return null;
    }
    const slope = classifyTerrainSlope(res, this.physicsConfig, false);
    const isFullWorld = this.chunkManager.config.chunkWidth >= 100;
    if (!isFullWorld) {
      return {
        x,
        z,
        height: res.height,
        normal: slope.normal,
        surfaceType: 'ice',
        biomeId: 'nova7_glacial_basin',
        regionId: 'nova7_glacial_basin',
        isWalkable: slope.walkable,
      };
    }

    const biome = classifyNova7Biome(x, z, res.height, slope.normal.y);
    return {
      x,
      z,
      height: res.height,
      normal: slope.normal,
      surfaceType: biome.surfaceType,
      biomeId: biome.biomeId,
      regionId: biome.regionId,
      isWalkable: slope.walkable,
    };
  }

  /**
   * Suppresses exterior heightfield collision when player is inside the Subglacial Shaft/Complex
   * or inside the enclosed 3D Frozen Cave / Crystal Network / Ancient Chamber volumes.
   */
  public shouldSuppressSurfaceCollision(x: number, y: number, z: number): boolean {
    if (this.disposed) return false;

    // 1. Outpost-04 Drill Shaft opening (vertical chute at x: 8..11, z: -88..-85)
    if (
      x >= SHAFT_BOUNDS.minX - 0.35 &&
      x <= SHAFT_BOUNDS.maxX + 0.35 &&
      z >= SHAFT_BOUNDS.minZ - 0.35 &&
      z <= SHAFT_BOUNDS.maxZ + 0.35 &&
      y <= SUBGLACIAL_SURFACE_Y + 0.45
    ) {
      return true;
    }

    // 2. Subglacial Research Complex lower level (y below surface apron)
    if (
      x >= -6 &&
      x <= 32 &&
      z >= -172 &&
      z <= -84 &&
      y < SUBGLACIAL_SURFACE_Y - 1.0
    ) {
      return true;
    }

    // 3. Enclosed 3D Frozen Cave, descent tunnel, Crystal Network & Ancient Chamber
    if (this.cavernHandle?.isInsideCaveVolume(x, y, z)) {
      return true;
    }

    return false;
  }

  public isInsideCaveOrUnderground(x: number, y: number, z: number): boolean {
    if (y < SUBGLACIAL_SURFACE_Y - 3.5) return true;
    const zone = this.cavernHandle?.getZoneAt(x, y, z) ?? null;
    return zone === 'crystal_network' || zone === 'ancient_chamber';
  }

  public getLandmarkInteractables(): readonly Nova7LandmarkInteractable[] {
    const out: Nova7LandmarkInteractable[] = [];
    if (this.sceneHandle?.landmarks) {
      out.push(...this.sceneHandle.landmarks.interactables);
    }
    if (this.cavernHandle) {
      out.push(...this.cavernHandle.interactables);
    }
    return out;
  }

  public raycastInteractTarget(
    origin: Vec3,
    direction: Vec3,
    maxDistance = 6.5
  ): ResourceNodeHit | null {
    if (this.disposed || this.spaceflightMode || !this.resourceNodes) return null;
    return this.resourceNodes.raycastNode(origin, direction, maxDistance);
  }

  public harvestResourceNode(nodeId: string): ResourceHarvestResult | null {
    if (this.disposed || this.spaceflightMode || !this.resourceNodes) return null;
    return this.resourceNodes.harvestNode(nodeId);
  }

  public setTargetHighlight(hit: ResourceNodeHit | null): void {
    this.resourceNodes?.setTargetHighlight(hit);
  }

  public raycast(
    origin: Vec3,
    direction: Vec3,
    options: WorldRaycastOptions = {}
  ): WorldHit | null {
    if (this.disposed || !this.chunkManager) return null;
    const maxDistance = options.maxDistance ?? 16;

    // 1. Prefer interactive 3D Resource Nodes when includeProps is not false
    if (options.includeProps !== false && this.resourceNodes) {
      const nodeHit = this.resourceNodes.raycastNode(origin, direction, maxDistance);
      if (nodeHit) {
        return {
          kind: 'prop',
          point: nodeHit.point,
          normal: nodeHit.normal,
          distance: nodeHit.distance,
          surfaceType: mapVoxelBlockToSurfaceType(nodeHit.node.definition.blockType),
          entityId: nodeHit.node.id,
          isProtected: false,
        };
      }
    }

    // 2. Terrain heightfield raymarch
    const len = Math.hypot(direction.x, direction.y, direction.z);
    if (len < 1e-6) return null;

    const dx = direction.x / len;
    const dy = direction.y / len;
    const dz = direction.z / len;

    const step = 0.25;
    let prevDist = 0;
    for (let d = step; d <= maxDistance; d += step) {
      const px = origin.x + dx * d;
      const py = origin.y + dy * d;
      const pz = origin.z + dz * d;
      const surface = this.chunkManager.sampleSurface(
        px,
        pz,
        this.scratchSurfaceResult
      );
      if (surface.inBounds && surface.height !== null && py <= surface.height) {
        let lo = prevDist;
        let hi = d;
        for (let iter = 0; iter < 5; iter++) {
          const mid = (lo + hi) * 0.5;
          const mx = origin.x + dx * mid;
          const my = origin.y + dy * mid;
          const mz = origin.z + dz * mid;
          const ms = this.chunkManager.sampleSurface(
            mx,
            mz,
            this.scratchSurfaceResult
          );
          if (ms.inBounds && ms.height !== null && my <= ms.height) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        const hitDist = (lo + hi) * 0.5;
        const hx = origin.x + dx * hitDist;
        const hy = origin.y + dy * hitDist;
        const hz = origin.z + dz * hitDist;
        const hitSample = this.chunkManager.sampleSurface(hx, hz);
        return {
          kind: 'terrain',
          point: { x: hx, y: hy, z: hz },
          normal: hitSample.normal,
          distance: hitDist,
          surfaceType: 'ice',
          isProtected: true,
        };
      }
      prevDist = d;
    }

    return null;
  }

  public raycastDistance(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number
  ): number {
    if (this.disposed || !this.chunkManager) return maxDistance;
    if (this.shouldSuppressSurfaceCollision(origin.x, origin.y, origin.z)) {
      return Math.min(maxDistance, 4.2);
    }
    const len = Math.hypot(direction.x, direction.y, direction.z);
    if (len < 1e-6) return maxDistance;

    const dx = direction.x / len;
    const dy = direction.y / len;
    const dz = direction.z / len;

    const step = 0.25;
    for (let d = step; d <= maxDistance; d += step) {
      const px = origin.x + dx * d;
      const py = origin.y + dy * d;
      const pz = origin.z + dz * d;
      const h = this.getSurfaceHeightAt(px, pz);
      if (h !== null && py <= h + 0.28) {
        return Math.max(0.65, d - step);
      }
    }

    return maxDistance;
  }

  public getStaticColliders(): StaticBoxCollider[] {
    if (this.disposed) return [];
    if (this.spaceflightMode) {
      return [...this.spaceflightCabinColliders];
    }
    const list: StaticBoxCollider[] = [];
    if (this.sceneHandle) {
      list.push(...this.sceneHandle.staticColliders);
    }
    if (this.landingPod) {
      list.push(this.landingPod.collider);
    }
    if (this.spacecraft) {
      list.push(...this.spacecraft.getColliders());
    }
    if (this.cavernHandle) {
      list.push(...this.cavernHandle.colliders);
    }
    if (this.dynamicOutpostColliders.length > 0) {
      list.push(...this.dynamicOutpostColliders);
    }
    if (this.dynamicUndergroundColliders.length > 0) {
      list.push(...this.dynamicUndergroundColliders);
    }
    if (this.dynamicBaseColliders.length > 0) {
      list.push(...this.dynamicBaseColliders);
    }
    if (this.environmentAssets) {
      const envColliders = this.environmentAssets.getStaticColliders();
      if (envColliders.length > 0) {
        list.push(...envColliders);
      }
    }
    for (const obj of this.worldObjects.values()) {
      if (obj.colliders && obj.colliders.length > 0) {
        list.push(...obj.colliders);
      }
    }
    return list;
  }

  public getProtectedLandmarkColliders(): StaticBoxCollider[] {
    const list: StaticBoxCollider[] = [];
    if (this.landingPod) list.push(this.landingPod.collider);
    if (this.spacecraft) list.push(this.spacecraft.getProtectionBounds());
    if (this.outpostProtectionBounds) list.push(this.outpostProtectionBounds);
    if (this.sceneHandle?.landmarks) {
      list.push(...this.sceneHandle.landmarks.colliders);
    }
    return list;
  }

  public getLandingPodPosition(): Vec3 {
    return this.landingPod?.getWorldPosition() ?? { x: 0.5, y: 6.0, z: -7.5 };
  }

  public getSpacecraftPosition(): Vec3 {
    return this.spacecraft?.getWorldPosition() ?? { x: 10.5, y: 6.0, z: -17.5 };
  }

  public getOutpostPosition(): Vec3 {
    return (
      this.silentOutpost?.getWorldPosition() ?? {
        x: OUTPOST_ANCHOR_XZ.x,
        y: OUTPOST_PLATEAU_HEIGHT,
        z: OUTPOST_ANCHOR_XZ.z,
      }
    );
  }

  public updateOutpostVisualState(
    state: SerializedOutpostState,
    activeColliders: StaticBoxCollider[],
    protectionBounds: StaticBoxCollider
  ): void {
    this.silentOutpost?.applyState(state);
    this.dynamicOutpostColliders = activeColliders;
    this.outpostProtectionBounds = protectionBounds;
  }

  public updateUndergroundVisualState(
    state: SerializedUndergroundState,
    activeColliders: StaticBoxCollider[],
    minSafeYProvider?: (x: number, z: number) => number,
    recoveryPositionProvider?: (x: number, z: number) => Vec3
  ): void {
    this.subglacialComplex?.applyState(state);
    this.dynamicUndergroundColliders = activeColliders;
    if (minSafeYProvider) this.minSafeYProvider = minSafeYProvider;
    if (recoveryPositionProvider) {
      this.recoveryPositionProvider = recoveryPositionProvider;
    }
  }

  public updateSpacecraftVisualState(visualState: ShipVisualState): void {
    this.spacecraft?.applyVisualState(visualState);
  }

  public updateSpacecraftLaunchPrepState(
    launchState: LaunchPrepVisualState
  ): void {
    this.spacecraft?.applyLaunchPrepState(launchState);
  }

  public triggerSpacecraftEngineTestPulse(): void {
    this.spacecraft?.triggerEngineTestPulse();
  }

  public syncBaseStructures(
    structures: PlacedBaseStructure[],
    activeColliders: StaticBoxCollider[]
  ): void {
    this.baseRenderer?.syncStructures(structures);
    this.dynamicBaseColliders = activeColliders;
  }

  public updatePlacementPreview(validation: BasePlacementValidation | null): void {
    this.placementPreview?.update(validation);
  }

  public setSpaceflightMode(
    active: boolean,
    cabinColliders: StaticBoxCollider[] = []
  ): void {
    this.spaceflightMode = active;
    this.spaceflightCabinColliders = cabinColliders;
    if (this.sceneHandle) {
      this.sceneHandle.setSpaceflightAtmosphere(active, this.scene);
      if (this.chunkManager) {
        this.chunkManager.group.visible = !active;
      }
    }
    if (this.campaignGroup) {
      this.campaignGroup.visible = !active;
    }
    if (this.resourceNodes) {
      this.resourceNodes.group.visible = !active;
    }
    if (this.environmentAssets) {
      this.environmentAssets.setVisible(!active);
    }
    if (active) {
      this.placementPreview?.update(null);
      this.resourceNodes?.setTargetHighlight(null);
    }
  }

  public setUndergroundAtmosphere(underground: boolean): void {
    if (this.undergroundAtmosphereActive === underground) return;
    this.undergroundAtmosphereActive = underground;
    this.sceneHandle?.setUndergroundAtmosphere(underground, this.scene);
  }

  public deployPortableLight(worldPos: Vec3): void {
    if (
      !this.campaignGroup ||
      !this.beaconBaseGeo ||
      !this.beaconLampGeo ||
      !this.beaconBaseMat ||
      !this.beaconLampMat
    ) {
      return;
    }
    const group = new THREE.Group();
    group.position.set(worldPos.x, worldPos.y, worldPos.z);

    const base = new THREE.Mesh(this.beaconBaseGeo, this.beaconBaseMat);
    base.position.y = 0.13;
    group.add(base);

    const lamp = new THREE.Mesh(this.beaconLampGeo, this.beaconLampMat);
    lamp.position.y = 0.42;
    group.add(lamp);

    const light = new THREE.PointLight(0xfbbf24, 4.2, 13, 1.8);
    light.position.y = 0.55;
    group.add(light);

    this.campaignGroup.add(group);
    this.portableLights.push({
      group,
      position: { x: worldPos.x, y: worldPos.y, z: worldPos.z },
    });
  }

  public getPortableLightPositions(): Vec3[] {
    return this.portableLights.map((entry) => ({ ...entry.position }));
  }

  public clearPortableLights(): void {
    for (const entry of this.portableLights) {
      this.campaignGroup?.remove(entry.group);
    }
    this.portableLights.length = 0;
  }

  public reconstructWorld(
    seed: number,
    _legacyModifications: ReadonlyArray<unknown>,
    preloadPoints: ReadonlyArray<Vec3>,
    portableLights: ReadonlyArray<Vec3> = []
  ): void {
    this.seededShift = seed;
    if (this.chunkManager && preloadPoints.length > 0) {
      const anchor = preloadPoints[0];
      if (
        anchor &&
        Number.isFinite(anchor.x) &&
        Number.isFinite(anchor.z) &&
        (Math.abs(anchor.x) > 160 || Math.abs(anchor.z) > 160)
      ) {
        this.chunkManager.ensureNeighborhoodLoaded(anchor.x, anchor.z);
      }
    }
    this.clearPortableLights();
    for (let i = 0; i < portableLights.length; i++) {
      this.deployPortableLight(portableLights[i]);
    }
  }

  public isSolidAt(bx: number, by: number, bz: number): boolean {
    if (this.disposed || !this.chunkManager) return false;
    const h = this.getSurfaceHeightAt(bx + 0.5, bz + 0.5);
    if (h === null) return false;
    return by + 0.5 <= h;
  }

  public getPlayableBounds(): WorldBounds {
    if (!this.chunkManager) {
      return { minX: -238, maxX: 238, minZ: -238, maxZ: 238 };
    }
    return this.chunkManager.getPlayableBounds(2);
  }

  public getMinSafeY(x: number, z: number): number {
    let minSafe = -10;
    const h = this.getSurfaceHeightAt(x, z);
    if (h !== null) {
      minSafe = Math.min(minSafe, h - 2);
    }
    if (this.cavernHandle?.isPointInFrozenCaveZone(x, z)) {
      minSafe = Math.min(minSafe, -12);
    }
    if (this.minSafeYProvider) {
      minSafe = Math.min(minSafe, this.minSafeYProvider(x, z));
    }
    // Never fall below subglacial basement floor recovery threshold
    if (x >= -6 && x <= 32 && z >= -172 && z <= -84) {
      minSafe = Math.min(minSafe, SUBGLACIAL_FLOOR_Y - 4);
    }
    return minSafe;
  }

  public getRecoveryPosition(x: number, z: number): Vec3 {
    if (
      this.recoveryPositionProvider &&
      x >= -6 &&
      x <= 32 &&
      z >= -172 &&
      z <= -84
    ) {
      return this.recoveryPositionProvider(x, z);
    }
    const cfg = this.chunkManager?.config.terrainConfig;
    const bounds = this.getPlayableBounds();
    const safeX = Number.isFinite(x)
      ? Math.max(bounds.minX, Math.min(bounds.maxX, x))
      : cfg?.spawnX ?? 0.5;
    const safeZ = Number.isFinite(z)
      ? Math.max(bounds.minZ, Math.min(bounds.maxZ, z))
      : cfg?.spawnZ ?? 1.5;
    const h = this.getSurfaceHeightAt(safeX, safeZ);
    if (h !== null) {
      return { x: safeX, y: h + 0.25, z: safeZ };
    }
    const sx = cfg?.spawnX ?? 0.5;
    const sz = cfg?.spawnZ ?? 1.5;
    const sh = this.getSurfaceHeightAt(sx, sz) ?? cfg?.baseHeight ?? 6;
    return { x: sx, y: sh + 0.25, z: sz };
  }

  public addWorldObject(object: WorldObject): void {
    if (this.disposed || !this.sceneHandle) return;
    if (this.worldObjects.has(object.id)) {
      this.removeWorldObject(object.id);
    }
    this.worldObjects.set(object.id, object);
    this.sceneHandle.group.add(object.object3D);
  }

  public removeWorldObject(id: string): boolean {
    const existing = this.worldObjects.get(id);
    if (!existing) return false;
    this.sceneHandle?.group.remove(existing.object3D);
    this.worldObjects.delete(id);
    return true;
  }

  public getWorldObjects(): ReadonlyArray<WorldObject> {
    return Array.from(this.worldObjects.values());
  }

  public updateAtmosphere(deltaTime: number, cameraPosition?: Vec3): void {
    if (this.disposed || !this.initialized || !this.sceneHandle) return;
    this.sceneHandle.update(deltaTime, cameraPosition);
  }

  public update(deltaTime: number, playerPosition?: Vec3): void {
    if (this.disposed || !this.initialized || !this.sceneHandle) return;
    this.sceneHandle.update(deltaTime, playerPosition);
    if (!this.spaceflightMode) {
      if (this.chunkManager && playerPosition) {
        this.chunkManager.updateStreaming(playerPosition, deltaTime, {
          cameraForwardX: this.cameraForwardX,
          cameraForwardZ: this.cameraForwardZ,
        });
      }
      this.landingPod?.update(deltaTime);
      this.spacecraft?.update(deltaTime);
      this.silentOutpost?.update(deltaTime);
      this.subglacialComplex?.update(deltaTime);
      this.cavernHandle?.update(deltaTime);
      this.resourceNodes?.update(deltaTime);
      this.baseRenderer?.update(deltaTime);
      this.environmentAssets?.update(deltaTime, playerPosition);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const obj of this.worldObjects.values()) {
      this.sceneHandle?.group.remove(obj.object3D);
    }
    this.worldObjects.clear();
    this.activeZones.clear();
    this.clearPortableLights();

    this.landingPod?.dispose();
    this.landingPod = null;
    this.spacecraft?.dispose();
    this.spacecraft = null;
    this.silentOutpost?.dispose();
    this.silentOutpost = null;
    this.subglacialComplex?.dispose();
    this.subglacialComplex = null;
    this.cavernHandle?.dispose();
    this.cavernHandle = null;
    this.resourceNodes?.dispose();
    this.resourceNodes = null;
    this.environmentAssets?.dispose();
    this.environmentAssets = null;
    this.baseRenderer?.dispose();
    this.baseRenderer = null;
    this.placementPreview?.dispose(this.scene);
    this.placementPreview = null;

    this.beaconBaseGeo?.dispose();
    this.beaconLampGeo?.dispose();
    this.beaconBaseMat?.dispose();
    this.beaconLampMat?.dispose();

    if (this.sceneHandle) {
      this.sceneHandle.dispose(this.scene);
      this.sceneHandle = null;
    }
    if (this.chunkManager) {
      this.chunkManager.dispose(this.scene);
      this.chunkManager = null;
    }
  }
}
