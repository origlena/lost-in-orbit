import * as THREE from 'three';
import { Vec3 } from '../engine/types';
import { BaseStructureRenderer } from './BaseStructureRenderer';
import {
  ChunkStreamer,
  ChunkStreamingConfig,
  VoxelActionResult,
} from './ChunkStreamer';
import { DamagedSpacecraftProp } from './DamagedSpacecraftProp';
import { LandingPodProp, StaticBoxCollider } from './LandingPodProp';
import { PlacementPreviewProp } from './PlacementPreviewProp';
import { createVoxelTextureAtlas, VoxelTextureAtlas } from './ProceduralTextures';
import { TargetBlockHighlight } from './TargetBlockHighlight';
import { VoxelChunk } from './VoxelChunk';
import { buildChunkMeshBuffers, createChunkGeometry } from './VoxelMesher';
import {
  VoxelModificationRecord,
  VoxelModificationStore,
} from './VoxelModificationStore';
import {
  MAX_INTERACTION_DISTANCE,
  raycastVoxelFromCamera,
  VoxelTargetHit,
} from './VoxelRaycast';
import { CHUNK_HEIGHT, CHUNK_SIZE, VoxelBlockType } from './VoxelTypes';
import { WorldEventBus } from './WorldEvents';
import { WorldGenerator } from './WorldGenerator';
import {
  BasePlacementValidation,
  PlacedBaseStructure,
} from '../gameplay/base/BaseTypes';
import { LaunchPrepVisualState } from '../gameplay/launch/LaunchPrepTypes';
import { ShipVisualState } from '../gameplay/ship/ShipTypes';
import {
  OUTPOST_ANCHOR_XZ,
  OUTPOST_PLATEAU_HEIGHT,
  SerializedOutpostState,
} from '../gameplay/outpost/OutpostTypes';
import { SilentOutpostProp } from './SilentOutpostProp';
import { SerializedUndergroundState } from '../gameplay/underground/UndergroundTypes';
import { SubglacialComplexProp } from './SubglacialComplexProp';

/**
 * Manages dynamic chunk streaming, face-culled Three.js chunk meshes, per-chunk crystal
 * outcrops, target block highlighting, mining/building mutations, Phase 3 spacecraft & base
 * visuals, and GPU disposal.
 */
export class WorldManager {
  public readonly worldGroup = new THREE.Group();
  public readonly generator: WorldGenerator;
  public readonly modifications: VoxelModificationStore;
  public readonly events: WorldEventBus;
  public readonly streamer: ChunkStreamer;

  private readonly chunkMeshes = new Map<string, THREE.Mesh>();
  private readonly chunkCrystalMeshes = new Map<string, THREE.InstancedMesh>();
  private readonly pendingMeshQueue: string[] = [];
  private readonly pendingMeshSet = new Set<string>();

  private readonly atlas: VoxelTextureAtlas;
  private readonly terrainMaterial: THREE.MeshStandardMaterial;
  private readonly crystalGeometry: THREE.BufferGeometry;
  private readonly crystalMaterial: THREE.MeshStandardMaterial;
  private readonly landingPod: LandingPodProp;
  private spacecraft: DamagedSpacecraftProp;
  private readonly silentOutpost: SilentOutpostProp;
  private readonly subglacialComplex: SubglacialComplexProp;
  private readonly baseRenderer: BaseStructureRenderer;
  private readonly placementPreview: PlacementPreviewProp;
  private readonly targetHighlight: TargetBlockHighlight;
  private readonly portableLights: Array<{ group: THREE.Group; position: Vec3 }> = [];
  private readonly beaconBaseGeo: THREE.CylinderGeometry;
  private readonly beaconLampGeo: THREE.OctahedronGeometry;
  private readonly beaconBaseMat: THREE.MeshStandardMaterial;
  private readonly beaconLampMat: THREE.MeshStandardMaterial;
  private readonly enableShadows: boolean;
  private readonly maxMeshesPerFrame = 3;
  private dynamicBaseColliders: StaticBoxCollider[] = [];
  private dynamicOutpostColliders: StaticBoxCollider[] = [];
  private dynamicUndergroundColliders: StaticBoxCollider[] = [];
  private outpostProtectionBounds: StaticBoxCollider | null = null;
  private combinedStaticColliders: StaticBoxCollider[] = [];
  private minSafeYProvider: ((x: number, z: number) => number) | null = null;
  private recoveryPositionProvider: ((x: number, z: number) => Vec3) | null = null;
  private spaceflightMode = false;
  private spaceflightCabinColliders: StaticBoxCollider[] = [];

  constructor(
    scene: THREE.Scene,
    maxAnisotropy: number,
    enableShadows: boolean,
    streamingConfig: Partial<ChunkStreamingConfig> = {}
  ) {
    this.enableShadows = enableShadows;
    this.generator = new WorldGenerator();
    this.modifications = new VoxelModificationStore();
    this.events = new WorldEventBus();
    this.streamer = new ChunkStreamer(
      this.generator,
      this.modifications,
      this.events,
      streamingConfig
    );

    this.atlas = createVoxelTextureAtlas(maxAnisotropy);
    this.terrainMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.atlas.albedoMap,
      bumpMap: this.atlas.bumpMap,
      bumpScale: 0.035,
      roughnessMap: this.atlas.roughnessMap,
      roughness: 0.92,
      metalness: 0.08,
      vertexColors: true,
    });

    // Shared geometry + material for instanced crystal shards across streamed chunks
    this.crystalGeometry = new THREE.ConeGeometry(0.22, 0.88, 5);
    this.crystalGeometry.translate(0, 0.44, 0);
    this.crystalMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0891b2),
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.15,
    });

    // Shared geometry + materials for crafted & deployed Portable Light Beacons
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

    // Synchronously preload initial spawn radius (5x5 chunks with default radius 2)
    this.streamer.preloadAround(0.5, 1.5);
    for (const chunk of this.streamer.getLoadedChunks()) {
      this.rebuildChunkMeshNow(chunk);
    }

    // Ground the damaged orbital landing pod on the central landing pad (0.5, surface, -7.5)
    const podX = 0.5;
    const podZ = -7.5;
    const podGroundY = this.getSurfaceY(Math.floor(podX), Math.floor(podZ));
    this.landingPod = new LandingPodProp(podX, podGroundY, podZ, enableShadows);
    this.worldGroup.add(this.landingPod.group);

    // Ground the damaged orbital spacecraft on the natural flat terrace at (10.5, surface, -17.5),
    // 14.1m from the Landing Pod (outside its 10.5m safe zone) and visible from spawn.
    const shipX = 10.5;
    const shipZ = -17.5;
    const shipGroundY = this.getSurfaceY(Math.floor(shipX), Math.floor(shipZ));
    this.spacecraft = new DamagedSpacecraftProp(
      shipX,
      shipGroundY,
      shipZ,
      enableShadows
    );
    this.worldGroup.add(this.spacecraft.group);

    // Ground Chapter 2's Silent Outpost deterministically on the flat northern plateau (16, 7, -82)
    this.silentOutpost = new SilentOutpostProp(
      OUTPOST_ANCHOR_XZ.x,
      OUTPOST_PLATEAU_HEIGHT,
      OUTPOST_ANCHOR_XZ.z,
      enableShadows
    );
    this.worldGroup.add(this.silentOutpost.group);

    // Mount Chapter 3's Sub-Glacial Drill Shaft, Research Complex & Archive Vault beneath Outpost-04
    this.subglacialComplex = new SubglacialComplexProp(enableShadows);
    this.worldGroup.add(this.subglacialComplex.group);

    this.baseRenderer = new BaseStructureRenderer(enableShadows);
    this.worldGroup.add(this.baseRenderer.group);

    this.refreshColliderIndex();

    this.targetHighlight = new TargetBlockHighlight(scene);
    this.placementPreview = new PlacementPreviewProp(scene);
    scene.add(this.worldGroup);
  }

  private refreshColliderIndex(): void {
    this.combinedStaticColliders = [
      this.landingPod.collider,
      ...this.spacecraft.getColliders(),
      ...this.dynamicOutpostColliders,
      ...this.dynamicUndergroundColliders,
      ...this.dynamicBaseColliders,
    ];
    const protectedList: StaticBoxCollider[] = [
      this.landingPod.collider,
      this.spacecraft.getProtectionBounds(),
      ...this.dynamicBaseColliders,
    ];
    if (this.outpostProtectionBounds) {
      protectedList.push(this.outpostProtectionBounds);
    }
    this.streamer.setProtectedColliders(protectedList);
  }

  public getLandingPodPosition(): Vec3 {
    return this.landingPod.getWorldPosition();
  }

  public getSpacecraftPosition(): Vec3 {
    return this.spacecraft.getWorldPosition();
  }

  public getOutpostPosition(): Vec3 {
    return this.silentOutpost.getWorldPosition();
  }

  public updateOutpostVisualState(
    state: SerializedOutpostState,
    activeColliders: StaticBoxCollider[],
    protectionBounds: StaticBoxCollider
  ): void {
    this.silentOutpost.applyState(state);
    this.dynamicOutpostColliders = activeColliders;
    this.outpostProtectionBounds = protectionBounds;
    this.refreshColliderIndex();
  }

  public updateUndergroundVisualState(
    state: SerializedUndergroundState,
    activeColliders: StaticBoxCollider[],
    minSafeYProvider?: (x: number, z: number) => number,
    recoveryPositionProvider?: (x: number, z: number) => Vec3
  ): void {
    this.subglacialComplex.applyState(state);
    this.dynamicUndergroundColliders = activeColliders;
    if (minSafeYProvider) this.minSafeYProvider = minSafeYProvider;
    if (recoveryPositionProvider) this.recoveryPositionProvider = recoveryPositionProvider;
    this.refreshColliderIndex();
  }

  public updateSpacecraftVisualState(visualState: ShipVisualState): void {
    this.spacecraft.applyVisualState(visualState);
    this.refreshColliderIndex();
  }

  public updateSpacecraftLaunchPrepState(launchState: LaunchPrepVisualState): void {
    this.spacecraft.applyLaunchPrepState(launchState);
  }

  public triggerSpacecraftEngineTestPulse(): void {
    this.spacecraft.triggerEngineTestPulse();
  }

  public syncBaseStructures(
    structures: PlacedBaseStructure[],
    activeColliders: StaticBoxCollider[]
  ): void {
    this.baseRenderer.syncStructures(structures);
    this.dynamicBaseColliders = activeColliders;
    this.refreshColliderIndex();
  }

  public updatePlacementPreview(validation: BasePlacementValidation | null): void {
    this.placementPreview.update(validation);
  }

  public getProtectedLandmarkColliders(): StaticBoxCollider[] {
    const list: StaticBoxCollider[] = [
      this.landingPod.collider,
      this.spacecraft.getProtectionBounds(),
    ];
    if (this.outpostProtectionBounds) {
      list.push(this.outpostProtectionBounds);
    }
    return list;
  }

  public setSpaceflightMode(
    active: boolean,
    cabinColliders: StaticBoxCollider[] = []
  ): void {
    this.spaceflightMode = active;
    this.spaceflightCabinColliders = cabinColliders;
    this.worldGroup.visible = !active;
    if (active) {
      this.targetHighlight.update(null);
      this.placementPreview.update(null);
    }
  }

  public isSpaceflightMode(): boolean {
    return this.spaceflightMode;
  }

  /**
   * Deploys a crafted Portable Light Beacon prop into the world with a local PointLight.
   */
  public deployPortableLight(worldPos: Vec3): void {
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

    this.worldGroup.add(group);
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
      this.worldGroup.remove(entry.group);
    }
    this.portableLights.length = 0;
  }

  /**
   * Reconstructs the entire voxel world deterministically from a seed, sparse modifications,
   * preload focus coordinates, and deployed portable lights. Disposes previous chunk meshes cleanly.
   */
  public reconstructWorld(
    seed: number,
    modifications: ReadonlyArray<VoxelModificationRecord>,
    preloadPoints: ReadonlyArray<Vec3>,
    portableLights: ReadonlyArray<Vec3> = []
  ): void {
    for (const key of Array.from(this.chunkMeshes.keys())) {
      this.disposeChunkVisuals(key);
    }
    for (const key of Array.from(this.chunkCrystalMeshes.keys())) {
      this.disposeChunkVisuals(key);
    }
    this.pendingMeshQueue.length = 0;
    this.pendingMeshSet.clear();
    this.clearPortableLights();

    this.generator.setSeed(seed);
    this.streamer.clear();
    this.modifications.importRecords(modifications);

    // Always preload the central landing basin so Pod & Spacecraft stay grounded cleanly
    this.streamer.preloadAround(0.5, 1.5);
    for (let i = 0; i < preloadPoints.length; i++) {
      const pt = preloadPoints[i];
      this.streamer.preloadAround(pt.x, pt.z);
    }

    for (const chunk of this.streamer.getLoadedChunks()) {
      this.rebuildChunkMeshNow(chunk);
    }

    // Re-seat damaged spacecraft cleanly if a different seed alters elevation at (10.5, -17.5)
    const shipX = 10.5;
    const shipZ = -17.5;
    const shipGroundY = this.getSurfaceY(Math.floor(shipX), Math.floor(shipZ));
    if (Math.abs(this.spacecraft.getWorldPosition().y - shipGroundY) > 0.01) {
      this.worldGroup.remove(this.spacecraft.group);
      this.spacecraft.dispose();
      this.spacecraft = new DamagedSpacecraftProp(
        shipX,
        shipGroundY,
        shipZ,
        this.enableShadows
      );
      this.worldGroup.add(this.spacecraft.group);
    }

    for (let i = 0; i < portableLights.length; i++) {
      this.deployPortableLight(portableLights[i]);
    }

    this.refreshColliderIndex();
  }

  private enqueueMeshRebuild(key: string): void {
    if (!this.pendingMeshSet.has(key)) {
      this.pendingMeshSet.add(key);
      this.pendingMeshQueue.push(key);
    }
  }

  private disposeChunkVisuals(key: string): void {
    const existingMesh = this.chunkMeshes.get(key);
    if (existingMesh) {
      this.worldGroup.remove(existingMesh);
      existingMesh.geometry.dispose();
      this.chunkMeshes.delete(key);
    }
    const existingCrystals = this.chunkCrystalMeshes.get(key);
    if (existingCrystals) {
      this.worldGroup.remove(existingCrystals);
      existingCrystals.dispose();
      this.chunkCrystalMeshes.delete(key);
    }
  }

  private rebuildChunkMeshNow(chunk: VoxelChunk): void {
    const key = chunk.getKey();
    this.disposeChunkVisuals(key);

    const buffers = buildChunkMeshBuffers(chunk, (wx, wy, wz) =>
      this.getBlock(wx, wy, wz)
    );
    if (buffers.faceCount > 0) {
      const geometry = createChunkGeometry(buffers);
      const mesh = new THREE.Mesh(geometry, this.terrainMaterial);
      mesh.position.set(chunk.chunkX * CHUNK_SIZE, 0, chunk.chunkZ * CHUNK_SIZE);
      mesh.castShadow = this.enableShadows;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.chunkMeshes.set(key, mesh);
    }

    // Rebuild per-chunk crystal outcrops (reuses shared geometry/material)
    const crystalMesh = this.buildChunkCrystalOutcrops(chunk);
    if (crystalMesh) {
      this.worldGroup.add(crystalMesh);
      this.chunkCrystalMeshes.set(key, crystalMesh);
    }

    chunk.dirty = false;
  }

  private buildChunkCrystalOutcrops(chunk: VoxelChunk): THREE.InstancedMesh | null {
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      scale: number;
      rotY: number;
      tilt: number;
    }> = [];
    const ox = chunk.chunkX * CHUNK_SIZE;
    const oz = chunk.chunkZ * CHUNK_SIZE;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let y = CHUNK_HEIGHT - 2; y >= 1; y--) {
          const b = chunk.getBlock(lx, y, lz);
          if (b === VoxelBlockType.AIR) continue;
          if (b === VoxelBlockType.CRYSTAL_ORE) {
            const wx = ox + lx;
            const wz = oz + lz;
            const hash =
              Math.abs(Math.sin(wx * 12.9898 + wz * 78.233) * 43758.5453) % 1;
            if (hash > 0.35) {
              placements.push({
                x: wx + 0.5,
                y: y + 1,
                z: wz + 0.5,
                scale: 0.72 + (hash - 0.35) * 0.75,
                rotY: hash * Math.PI * 2,
                tilt: (hash - 0.65) * 0.35,
              });
            }
          }
          break;
        }
      }
    }

    if (placements.length === 0) return null;

    const inst = new THREE.InstancedMesh(
      this.crystalGeometry,
      this.crystalMaterial,
      placements.length
    );
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    placements.forEach((p, i) => {
      dummy.position.set(p.x, p.y - 0.04, p.z);
      dummy.rotation.set(p.tilt, p.rotY, p.tilt * 0.6);
      dummy.scale.set(p.scale, p.scale * 1.15, p.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.52 + (i % 5) * 0.015, 0.85, 0.62);
      inst.setColorAt(i, tint);
    });

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    return inst;
  }

  /**
   * Advances dynamic chunk streaming around player position, unloading out-of-range
   * chunk meshes and building up to `maxMeshesPerFrame` dirty chunk meshes per tick.
   */
  public updateStreaming(playerX: number, playerZ: number): number {
    if (this.spaceflightMode) {
      return 0;
    }
    const result = this.streamer.updateStreaming(playerX, playerZ);

    for (let i = 0; i < result.unloadedKeys.length; i++) {
      const key = result.unloadedKeys[i];
      this.disposeChunkVisuals(key);
      this.pendingMeshSet.delete(key);
    }

    for (let i = 0; i < result.dirtyMeshKeys.length; i++) {
      this.enqueueMeshRebuild(result.dirtyMeshKeys[i]);
    }

    let rebuilt = 0;
    while (rebuilt < this.maxMeshesPerFrame && this.pendingMeshQueue.length > 0) {
      const key = this.pendingMeshQueue.shift()!;
      this.pendingMeshSet.delete(key);
      const chunk = this.streamer.getChunkByKey(key);
      if (chunk && chunk.dirty) {
        this.rebuildChunkMeshNow(chunk);
        rebuilt++;
      }
    }

    return result.pendingCount + this.pendingMeshQueue.length;
  }

  /**
   * Immediately rebuilds only the chunks affected by a player mining/building action
   * so terrain geometry and cross-chunk boundaries update on the exact same frame.
   */
  private rebuildAffectedChunksImmediate(keys: string[]): void {
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      this.pendingMeshSet.delete(key);
      const chunk = this.streamer.getChunkByKey(key);
      if (chunk && chunk.dirty) {
        this.rebuildChunkMeshNow(chunk);
      }
    }
  }

  public raycastTarget(
    cameraPos: Vec3,
    cameraDir: Vec3,
    playerEyePos: Vec3,
    maxDistance = MAX_INTERACTION_DISTANCE
  ): VoxelTargetHit | null {
    if (this.spaceflightMode) {
      return null;
    }
    return raycastVoxelFromCamera(
      cameraPos,
      cameraDir,
      playerEyePos,
      maxDistance,
      {
        isChunkLoaded: (cx, cz) => this.streamer.isChunkLoaded(cx, cz),
        getBlock: (wx, wy, wz) => this.streamer.getBlock(wx, wy, wz),
        isProtectedVoxel: (wx, wy, wz) => this.streamer.isProtectedVoxel(wx, wy, wz),
      }
    );
  }

  public setTargetHighlight(hit: VoxelTargetHit | null): void {
    this.targetHighlight.update(hit);
  }

  public mineTarget(
    target: VoxelTargetHit | null,
    playerPos: Vec3
  ): VoxelActionResult {
    const res = this.streamer.mineTarget(target, playerPos);
    if (res.ok) {
      this.rebuildAffectedChunksImmediate(res.affectedChunks);
    }
    return res;
  }

  public placeBlockAtTarget(
    target: VoxelTargetHit | null,
    blockType: VoxelBlockType,
    playerPos: Vec3
  ): VoxelActionResult {
    const res = this.streamer.placeBlockAtTarget(target, blockType, playerPos);
    if (res.ok) {
      this.rebuildAffectedChunksImmediate(res.affectedChunks);
    }
    return res;
  }

  public getChunkCount(): number {
    return this.streamer.getLoadedChunkCount();
  }

  public getBlock(wx: number, wy: number, wz: number): VoxelBlockType {
    if (this.spaceflightMode) {
      return wy < 0 ? VoxelBlockType.ALLOY_PLATE : VoxelBlockType.AIR;
    }
    return this.streamer.getBlock(wx, wy, wz);
  }

  public isSolidAt(bx: number, by: number, bz: number): boolean {
    if (this.spaceflightMode) {
      if (by < 0) return true;
      if (by >= 4) return true;
      if (bx <= -5 || bx >= 5 || bz <= -8 || bz >= 6) return true;
      return false;
    }
    return this.streamer.isSolidAt(bx, by, bz);
  }

  public getSurfaceY(wx: number, wz: number): number {
    if (this.spaceflightMode) {
      return 0;
    }
    return this.streamer.getSurfaceY(wx, wz);
  }

  public getStaticColliders(): StaticBoxCollider[] {
    if (this.spaceflightMode) {
      return this.spaceflightCabinColliders;
    }
    return this.combinedStaticColliders;
  }

  public getPlayableBounds(): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  } {
    if (this.spaceflightMode) {
      return {
        minX: -3.85,
        maxX: 3.85,
        minZ: -6.5,
        maxZ: 4.4,
      };
    }
    return this.streamer.getLoadedWorldBounds();
  }

  public getMinSafeY(x: number, z: number): number {
    if (this.spaceflightMode) {
      return -0.2;
    }
    return this.minSafeYProvider ? this.minSafeYProvider(x, z) : 1;
  }

  public getRecoveryPosition(x: number, z: number): Vec3 {
    if (this.spaceflightMode) {
      return { x: 0, y: 0.05, z: 0.2 };
    }
    return this.recoveryPositionProvider
      ? this.recoveryPositionProvider(x, z)
      : { x, y: 8, z };
  }

  /**
   * Steps along a ray to find the nearest solid voxel or static collider hit distance
   * (used for 3rd-person camera pull-in outdoors and inside underground rooms).
   */
  public raycastTerrainDistance(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance: number
  ): number {
    const colliders = this.spaceflightMode
      ? this.spaceflightCabinColliders
      : this.combinedStaticColliders;
    const step = 0.2;
    let dist = 0.25;
    while (dist < maxDistance) {
      const px = origin.x + direction.x * dist;
      const py = origin.y + direction.y * dist;
      const pz = origin.z + direction.z * dist;
      if (this.isSolidAt(Math.floor(px), Math.floor(py), Math.floor(pz))) {
        return Math.max(0.65, dist - 0.35);
      }
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (
          px >= c.minX &&
          px <= c.maxX &&
          py >= c.minY &&
          py <= c.maxY &&
          pz >= c.minZ &&
          pz <= c.maxZ
        ) {
          return Math.max(0.65, dist - 0.35);
        }
      }
      dist += step;
    }
    return maxDistance;
  }

  public update(dt: number): void {
    this.landingPod.update(dt);
    this.spacecraft.update(dt);
    this.silentOutpost.update(dt);
    this.subglacialComplex.update(dt);
    this.baseRenderer.update(dt);
  }

  public dispose(scene: THREE.Scene): void {
    for (const key of Array.from(this.chunkMeshes.keys())) {
      this.disposeChunkVisuals(key);
    }
    for (const key of Array.from(this.chunkCrystalMeshes.keys())) {
      this.disposeChunkVisuals(key);
    }
    this.pendingMeshQueue.length = 0;
    this.pendingMeshSet.clear();
    this.streamer.clear();
    this.events.clear();

    this.clearPortableLights();
    this.targetHighlight.dispose(scene);
    this.placementPreview.dispose(scene);
    this.landingPod.dispose();
    this.spacecraft.dispose();
    this.silentOutpost.dispose();
    this.subglacialComplex.dispose();
    this.baseRenderer.dispose();
    this.terrainMaterial.dispose();
    this.crystalGeometry.dispose();
    this.crystalMaterial.dispose();
    this.beaconBaseGeo.dispose();
    this.beaconLampGeo.dispose();
    this.beaconBaseMat.dispose();
    this.beaconLampMat.dispose();
    this.atlas.dispose();

    scene.remove(this.worldGroup);
  }
}
