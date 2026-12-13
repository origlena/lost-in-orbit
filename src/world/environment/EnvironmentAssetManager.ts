/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { AssetManager } from '../../assets/AssetManager';
import { AssetQualityProfile } from '../../assets/AssetQualityProfile';
import { LoadedModelInstance } from '../../assets/ModelLoader';
import { StaticBoxCollider, Vec3 } from '../../engine/types';
import { TerrainChunkManager } from '../terrain/chunks/TerrainChunkManager';
import {
  EnvironmentAssetSpec,
  getEnvironmentAssetSpec,
  getEnvironmentQualityBudget,
  NOVA7_ENVIRONMENT_ASSET_SPECS,
} from './EnvironmentAssetConfig';
import { EnvironmentAssetRegistry } from './EnvironmentAssetRegistry';
import {
  EnvironmentAssetValidationReport,
  validateEnvironmentAsset,
} from './EnvironmentAssetValidator';
import {
  EnvironmentAssetRuntimeEntry,
  EnvironmentDiagnosticsSnapshot,
  estimateGeometryBytes,
} from './EnvironmentDiagnostics';
import { EnvironmentMaterialProfiles } from './EnvironmentMaterialProfiles';
import {
  EnvironmentPlacementRecord,
  generateEnvironmentChunkPlacements,
} from './EnvironmentPlacementSystem';

interface ExtractedPrimitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
  castShadow: boolean;
  receiveShadow: boolean;
  triangleCount: number;
  isEmissive: boolean;
  baseEmissiveIntensity: number;
}

interface LoadedEnvironmentTemplate {
  assetId: string;
  spec: EnvironmentAssetSpec;
  loadedInstance: LoadedModelInstance | null;
  primitives: ExtractedPrimitive[];
  calibratedMaterials: THREE.Material[];
  fallbackGeometries: THREE.BufferGeometry[];
  usingFallback: boolean;
  loadDurationMs: number;
  triangleCount: number;
  geometryBytes: number;
  validation: EnvironmentAssetValidationReport | null;
  lastError: string | null;
}

interface ChunkInstancedBatch {
  assetId: string;
  spec: EnvironmentAssetSpec;
  meshes: THREE.InstancedMesh[];
  instanceCount: number;
  maxDistance: number;
  shadowDistance: number;
  usingFallback: boolean;
}

interface ChunkClonedProp {
  placementId: string;
  assetId: string;
  spec: EnvironmentAssetSpec;
  group: THREE.Group;
  position: Vec3;
  maxDistance: number;
  shadowDistance: number;
  usingFallback: boolean;
}

interface ActiveEnvironmentChunk {
  chunkKey: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  halfSpan: number;
  group: THREE.Group;
  placements: EnvironmentPlacementRecord[];
  batches: ChunkInstancedBatch[];
  clonedProps: ChunkClonedProp[];
  colliders: StaticBoxCollider[];
  visible: boolean;
}

export interface EnvironmentAssetManagerOptions {
  enableShadows?: boolean;
  qualityProfile?: AssetQualityProfile;
  hardwareMaxAnisotropy?: number;
  /** Optional custom world seed override (otherwise reads from TerrainChunkManager). */
  worldSeed?: number;
}

const _mat4A = new THREE.Matrix4();
const _mat4B = new THREE.Matrix4();
const _posVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();

function nowMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function createGracefulFallbackPrimitives(
  spec: EnvironmentAssetSpec
): {
  primitives: ExtractedPrimitive[];
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
} {
  const w = Math.max(0.4, spec.expectedBounds.width * 0.45);
  const h = Math.max(0.4, spec.expectedBounds.height * 0.85);
  const geo =
    spec.category === 'crystal_formation'
      ? new THREE.OctahedronGeometry(Math.max(w, h * 0.35), 0)
      : spec.category === 'natural_formation'
        ? new THREE.DodecahedronGeometry(Math.max(w * 0.7, h * 0.45), 0)
        : new THREE.BoxGeometry(w * 1.4, h, Math.max(0.4, spec.expectedBounds.depth * 0.65));
  geo.translate(0, h * 0.5, 0);

  const colorHex =
    spec.category === 'crystal_formation'
      ? 0x38bdf8
      : spec.category === 'natural_formation'
        ? 0x64748b
        : spec.category === 'environmental_prop'
          ? 0xd97706
          : 0x94a3b8;

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: spec.category === 'crystal_formation' ? 0.25 : 0.78,
    metalness: spec.category === 'scifi_structure' ? 0.55 : 0.12,
    emissive: spec.category === 'crystal_formation' ? 0x0e7490 : 0x000000,
    emissiveIntensity: spec.category === 'crystal_formation' ? 0.35 : 0,
  });
  mat.name = `env_fallback_${spec.id}`;

  const index = geo.getIndex();
  const posAttr = geo.getAttribute('position');
  const triCount = index
    ? Math.floor(index.count / 3)
    : posAttr
      ? Math.floor(posAttr.count / 3)
      : 0;

  return {
    primitives: [
      {
        geometry: geo,
        material: mat,
        localMatrix: new THREE.Matrix4(),
        castShadow: spec.castShadow,
        receiveShadow: spec.receiveShadow,
        triangleCount: triCount,
        isEmissive: spec.category === 'crystal_formation',
        baseEmissiveIntensity: spec.category === 'crystal_formation' ? 0.35 : 0,
      },
    ],
    materials: [mat],
    geometries: [geo],
  };
}

/**
 * Production runtime coordinator for Stage 2.0C.4.1 NOVA-7 Environment Assets.
 *
 * - Reuses the existing `AssetManager` / `ModelLoader` / `AssetCache` pipeline.
 * - Synchronizes chunk-aware deterministic placements with `TerrainChunkManager`.
 * - Batches static repeated formations via `THREE.InstancedMesh` (with shared
 *   geometry, calibrated PBR materials, per-instance frost tint variation, and
 *   frustum culling) and renders modular sci-fi structures as cloned groups.
 * - Supports live `MOBILE` / `BALANCED` / `QUALITY` switching, distance culling,
 *   graceful fallback on failed GLBs, and deterministic GPU resource disposal.
 */
export class EnvironmentAssetManager {
  public readonly group: THREE.Group;
  public readonly envRegistry: EnvironmentAssetRegistry;
  public readonly materialProfiles: EnvironmentMaterialProfiles;

  private readonly assets: AssetManager;
  private readonly enableShadows: boolean;
  private readonly worldSeedOverride?: number;

  private qualityProfile: AssetQualityProfile;
  private readonly templates = new Map<string, LoadedEnvironmentTemplate>();
  private readonly inflightLoads = new Map<string, Promise<LoadedEnvironmentTemplate>>();
  private readonly activeChunks = new Map<string, ActiveEnvironmentChunk>();
  private readonly activeChunkKeysScratch = new Set<string>();
  private readonly loadDurationsMs: number[] = [];

  private chunkManager: TerrainChunkManager | null = null;
  private elapsedTime = 0;
  private lastPlayerPos: Vec3 = { x: 0, y: 6, z: 0 };
  private visibleInstances = 0;
  private culledInstances = 0;
  private disposed = false;

  constructor(
    assets: AssetManager,
    options: EnvironmentAssetManagerOptions = {}
  ) {
    this.assets = assets;
    this.enableShadows = options.enableShadows ?? false;
    this.qualityProfile = options.qualityProfile ?? assets.getQualityProfile();
    this.worldSeedOverride = options.worldSeed;

    this.group = new THREE.Group();
    this.group.name = 'nova7_environment_assets';

    this.envRegistry = new EnvironmentAssetRegistry();
    this.envRegistry.syncToAssetRegistry(this.assets.registry);

    this.materialProfiles = new EnvironmentMaterialProfiles(
      this.qualityProfile,
      options.hardwareMaxAnisotropy ?? 4
    );
  }

  public attachToTerrain(
    parentGroup: THREE.Object3D,
    chunkManager: TerrainChunkManager
  ): void {
    if (this.disposed) return;
    this.chunkManager = chunkManager;
    if (this.group.parent !== parentGroup) {
      parentGroup.add(this.group);
    }
    this.syncChunks(this.lastPlayerPos);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public getQualityProfile(): AssetQualityProfile {
    return this.qualityProfile;
  }

  public setQualityProfile(
    profile: AssetQualityProfile,
    hardwareMaxAnisotropy?: number
  ): void {
    if (this.disposed) return;
    if (
      this.qualityProfile === profile &&
      hardwareMaxAnisotropy === undefined
    ) {
      return;
    }
    this.qualityProfile = profile;
    this.materialProfiles.setQualityProfile(profile, hardwareMaxAnisotropy);

    // Recalibrate existing loaded templates' materials to reflect new detail-map / transparency rules
    for (const template of this.templates.values()) {
      this.recalibrateTemplateMaterials(template);
    }

    // Rebuild active chunks cleanly under the new density/cull/shadow profile
    if (this.chunkManager) {
      this.clearAllChunks();
      this.syncChunks(this.lastPlayerPos);
    }
  }

  /**
   * Loads (or returns cached) a single environment asset template through `AssetManager`,
   * validating via `EnvironmentAssetValidator` and falling back gracefully on failure.
   */
  public async loadAssetTemplate(
    assetId: string
  ): Promise<LoadedEnvironmentTemplate> {
    if (this.disposed) {
      throw new Error('EnvironmentAssetManager has been disposed.');
    }
    const existing = this.templates.get(assetId);
    if (existing) return existing;

    const inflight = this.inflightLoads.get(assetId);
    if (inflight) return inflight;

    const spec =
      this.envRegistry.get(assetId) ??
      getEnvironmentAssetSpec(assetId);
    if (!spec) {
      throw new Error(`Unknown environment asset '${assetId}'.`);
    }

    const promise = this.performTemplateLoad(spec).finally(() => {
      this.inflightLoads.delete(assetId);
    });
    this.inflightLoads.set(assetId, promise);
    return promise;
  }

  private async performTemplateLoad(
    spec: EnvironmentAssetSpec
  ): Promise<LoadedEnvironmentTemplate> {
    const startMs = nowMs();
    try {
      const loadedInstance = await this.assets.loadModel(spec.id, {
        castShadow: spec.castShadow && this.enableShadows,
        receiveShadow: spec.receiveShadow && this.enableShadows,
      });

      if (this.disposed) {
        loadedInstance.dispose();
        throw new Error('EnvironmentAssetManager disposed during load.');
      }

      const validation = validateEnvironmentAsset(loadedInstance.scene, spec);
      if (!validation.valid) {
        loadedInstance.dispose();
        throw new Error(
          `Environment validation failed for '${spec.id}': ${validation.errors.join('; ')}`
        );
      }

      loadedInstance.scene.updateMatrixWorld(true);
      const primitives: ExtractedPrimitive[] = [];
      const calibratedMaterials: THREE.Material[] = [];
      let totalTris = 0;
      let totalGeoBytes = 0;
      const countedGeos = new Set<THREE.BufferGeometry>();

      loadedInstance.scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;

        const srcMat = Array.isArray(mesh.material)
          ? mesh.material[0]
          : mesh.material;
        if (!srcMat) return;

        const calibrated = this.materialProfiles.calibrateMaterial(srcMat, spec);
        calibratedMaterials.push(calibrated);

        const index = mesh.geometry.getIndex();
        const posAttr = mesh.geometry.getAttribute('position');
        const triCount = index
          ? Math.floor(index.count / 3)
          : posAttr
            ? Math.floor(posAttr.count / 3)
            : 0;
        totalTris += triCount;

        if (!countedGeos.has(mesh.geometry)) {
          countedGeos.add(mesh.geometry);
          totalGeoBytes += estimateGeometryBytes(mesh.geometry);
        }

        const std = calibrated as THREE.MeshStandardMaterial;
        const isEmissive = Boolean(
          std.emissive &&
            (std.emissive.r > 0.01 ||
              std.emissive.g > 0.01 ||
              std.emissive.b > 0.01)
        );

        primitives.push({
          geometry: mesh.geometry,
          material: calibrated,
          localMatrix: mesh.matrixWorld.clone(),
          castShadow: spec.castShadow,
          receiveShadow: spec.receiveShadow,
          triangleCount: triCount,
          isEmissive,
          baseEmissiveIntensity: std.emissiveIntensity ?? 0,
        });
      });

      if (primitives.length === 0) {
        loadedInstance.dispose();
        throw new Error(`Environment GLB '${spec.id}' produced zero renderable primitives.`);
      }

      const duration = Math.max(0, nowMs() - startMs);
      this.loadDurationsMs.push(duration);

      const template: LoadedEnvironmentTemplate = {
        assetId: spec.id,
        spec,
        loadedInstance,
        primitives,
        calibratedMaterials,
        fallbackGeometries: [],
        usingFallback: false,
        loadDurationMs: duration,
        triangleCount: totalTris,
        geometryBytes: totalGeoBytes,
        validation,
        lastError: null,
      };
      this.templates.set(spec.id, template);
      return template;
    } catch (err) {
      if (this.disposed) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      const duration = Math.max(0, nowMs() - startMs);
      this.loadDurationsMs.push(duration);

      const fb = createGracefulFallbackPrimitives(spec);
      let geoBytes = 0;
      let triCount = 0;
      for (const p of fb.primitives) {
        geoBytes += estimateGeometryBytes(p.geometry);
        triCount += p.triangleCount;
      }

      const fallbackTemplate: LoadedEnvironmentTemplate = {
        assetId: spec.id,
        spec,
        loadedInstance: null,
        primitives: fb.primitives,
        calibratedMaterials: fb.materials,
        fallbackGeometries: fb.geometries,
        usingFallback: true,
        loadDurationMs: duration,
        triangleCount: triCount,
        geometryBytes: geoBytes,
        validation: null,
        lastError: msg,
      };
      this.templates.set(spec.id, fallbackTemplate);
      return fallbackTemplate;
    }
  }

  private recalibrateTemplateMaterials(template: LoadedEnvironmentTemplate): void {
    if (template.usingFallback || !template.loadedInstance) return;
    // Dispose previously cloned calibrated materials
    for (const m of template.calibratedMaterials) {
      m.dispose();
    }
    template.calibratedMaterials.length = 0;

    let primIdx = 0;
    template.loadedInstance.scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const srcMat = Array.isArray(mesh.material)
        ? mesh.material[0]
        : mesh.material;
      if (!srcMat || primIdx >= template.primitives.length) return;
      const calibrated = this.materialProfiles.calibrateMaterial(
        srcMat,
        template.spec
      );
      template.calibratedMaterials.push(calibrated);
      template.primitives[primIdx].material = calibrated;
      const std = calibrated as THREE.MeshStandardMaterial;
      template.primitives[primIdx].baseEmissiveIntensity =
        std.emissiveIntensity ?? 0;
      primIdx++;
    });
  }

  public async waitForPendingLoads(): Promise<void> {
    if (this.inflightLoads.size === 0) return;
    await Promise.allSettled(Array.from(this.inflightLoads.values()));
  }

  /**
   * Synchronizes environment chunks with `TerrainChunkManager.getChunks()`,
   * updates distance culling, and gently animates restrained crystal/beacon emissives.
   */
  public update(deltaTime: number, playerPosition?: Vec3): void {
    if (this.disposed || !this.chunkManager) return;
    if (playerPosition) {
      this.lastPlayerPos = { ...playerPosition };
    }

    this.syncChunks(this.lastPlayerPos);
    this.updateCullingAndShadows(this.lastPlayerPos);

    if (Number.isFinite(deltaTime) && deltaTime > 0) {
      this.elapsedTime += Math.min(0.1, deltaTime);
      this.updateRestrainedEmissivePulse();
    }
  }

  private syncChunks(playerPos: Vec3): void {
    if (!this.chunkManager) return;
    const budget = getEnvironmentQualityBudget(this.qualityProfile);
    const loadedChunks = this.chunkManager.getChunks();

    // Prioritize closest terrain chunks up to maxActiveEnvChunks budget
    const sorted = loadedChunks
      .map((chunk) => {
        const dx = chunk.bounds.centerX - playerPos.x;
        const dz = chunk.bounds.centerZ - playerPos.z;
        return { chunk, distSq: dx * dx + dz * dz };
      })
      .sort((a, b) => a.distSq - b.distSq);

    this.activeChunkKeysScratch.clear();
    const limit = Math.min(sorted.length, budget.maxActiveEnvChunks);
    for (let i = 0; i < limit; i++) {
      const chunk = sorted[i].chunk;
      this.activeChunkKeysScratch.add(chunk.key);
      if (!this.activeChunks.has(chunk.key)) {
        this.mountChunk(chunk.key, chunk.coord.cx, chunk.coord.cz, chunk.bounds);
      }
    }

    // Unload chunks that streamed out or exceeded active budget
    for (const [key] of this.activeChunks) {
      if (!this.activeChunkKeysScratch.has(key)) {
        this.unmountChunk(key);
      }
    }
  }

  private mountChunk(
    chunkKey: string,
    cx: number,
    cz: number,
    bounds: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      centerX: number;
      centerZ: number;
    }
  ): void {
    if (!this.chunkManager) return;
    const worldSeed =
      this.worldSeedOverride ?? this.chunkManager.config.seed;

    const placements = generateEnvironmentChunkPlacements({
      worldSeed,
      chunkCoord: { cx, cz },
      chunkConfig: this.chunkManager.config,
      qualityProfile: this.qualityProfile,
      sampleSurface: (wx, wz) => this.chunkManager!.sampleSurface(wx, wz),
    });

    const chunkGroup = new THREE.Group();
    chunkGroup.name = `env_chunk_${chunkKey}`;
    this.group.add(chunkGroup);

    const colliders: StaticBoxCollider[] = [];
    const groupedByAsset = new Map<string, EnvironmentPlacementRecord[]>();
    for (let i = 0; i < placements.length; i++) {
      const rec = placements[i];
      if (rec.collider) colliders.push(rec.collider);
      let list = groupedByAsset.get(rec.assetId);
      if (!list) {
        list = [];
        groupedByAsset.set(rec.assetId, list);
      }
      list.push(rec);
    }

    const activeChunk: ActiveEnvironmentChunk = {
      chunkKey,
      cx,
      cz,
      centerX: bounds.centerX,
      centerZ: bounds.centerZ,
      halfSpan: Math.max(
        bounds.maxX - bounds.centerX,
        bounds.maxZ - bounds.centerZ
      ),
      group: chunkGroup,
      placements,
      batches: [],
      clonedProps: [],
      colliders,
      visible: true,
    };
    this.activeChunks.set(chunkKey, activeChunk);

    // Trigger deduplicated async GLB loading & populate chunk once each asset resolves
    for (const [assetId, records] of groupedByAsset) {
      const cached = this.templates.get(assetId);
      if (cached) {
        this.populateChunkAsset(activeChunk, cached, records);
      } else {
        void this.loadAssetTemplate(assetId)
          .then((template) => {
            if (this.disposed) return;
            const stillActive = this.activeChunks.get(chunkKey);
            if (!stillActive || stillActive !== activeChunk) return;
            this.populateChunkAsset(activeChunk, template, records);
          })
          .catch(() => {
            // loadAssetTemplate catches and builds fallback; guard against disposal race
          });
      }
    }
  }

  private populateChunkAsset(
    chunk: ActiveEnvironmentChunk,
    template: LoadedEnvironmentTemplate,
    records: EnvironmentPlacementRecord[]
  ): void {
    if (records.length === 0) return;
    const spec = template.spec;
    const budget = getEnvironmentQualityBudget(this.qualityProfile);
    const allowShadows = this.enableShadows && budget.allowShadows;
    const maxDist = spec.lod.maxDistanceByQuality[this.qualityProfile];
    const shadowDist = spec.lod.shadowDistanceByQuality[this.qualityProfile];

    if (spec.renderMode === 'instanced') {
      const meshes: THREE.InstancedMesh[] = [];

      for (let p = 0; p < template.primitives.length; p++) {
        const prim = template.primitives[p];
        const instMesh = new THREE.InstancedMesh(
          prim.geometry,
          prim.material,
          records.length
        );
        instMesh.name = `env_inst_${chunk.chunkKey}_${spec.id}_p${p}`;
        instMesh.castShadow = allowShadows && prim.castShadow;
        instMesh.receiveShadow = allowShadows && prim.receiveShadow;
        instMesh.frustumCulled = true;

        const useColorVariation =
          spec.category === 'natural_formation' ||
          spec.category === 'crystal_formation';

        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          _posVec.set(rec.position.x, rec.position.y, rec.position.z);
          _quat.set(
            rec.quaternion[0],
            rec.quaternion[1],
            rec.quaternion[2],
            rec.quaternion[3]
          );
          _scaleVec.setScalar(rec.scale);
          _mat4A.compose(_posVec, _quat, _scaleVec);
          _mat4B.multiplyMatrices(_mat4A, prim.localMatrix);
          instMesh.setMatrixAt(i, _mat4B);

          if (useColorVariation) {
            _color.setHex(rec.tintHex);
            instMesh.setColorAt(i, _color);
          }
        }

        instMesh.instanceMatrix.needsUpdate = true;
        if (instMesh.instanceColor) {
          instMesh.instanceColor.needsUpdate = true;
        }
        instMesh.computeBoundingSphere();
        instMesh.computeBoundingBox();

        chunk.group.add(instMesh);
        meshes.push(instMesh);
      }

      chunk.batches.push({
        assetId: spec.id,
        spec,
        meshes,
        instanceCount: records.length,
        maxDistance: maxDist,
        shadowDistance: shadowDist,
        usingFallback: template.usingFallback,
      });
    } else {
      // Cloned render mode for hero modular sci-fi structures
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        const propGroup = new THREE.Group();
        propGroup.name = `env_struct_${rec.id}`;
        propGroup.position.set(rec.position.x, rec.position.y, rec.position.z);
        propGroup.quaternion.set(
          rec.quaternion[0],
          rec.quaternion[1],
          rec.quaternion[2],
          rec.quaternion[3]
        );
        propGroup.scale.setScalar(rec.scale);

        for (let p = 0; p < template.primitives.length; p++) {
          const prim = template.primitives[p];
          const mesh = new THREE.Mesh(prim.geometry, prim.material);
          mesh.applyMatrix4(prim.localMatrix);
          mesh.castShadow = allowShadows && prim.castShadow;
          mesh.receiveShadow = allowShadows && prim.receiveShadow;
          mesh.frustumCulled = true;
          propGroup.add(mesh);
        }

        chunk.group.add(propGroup);
        chunk.clonedProps.push({
          placementId: rec.id,
          assetId: spec.id,
          spec,
          group: propGroup,
          position: rec.position,
          maxDistance: maxDist,
          shadowDistance: shadowDist,
          usingFallback: template.usingFallback,
        });
      }
    }
  }

  private updateCullingAndShadows(playerPos: Vec3): void {
    const budget = getEnvironmentQualityBudget(this.qualityProfile);
    const allowShadows = this.enableShadows && budget.allowShadows;
    let visibleCount = 0;
    let culledCount = 0;

    for (const chunk of this.activeChunks.values()) {
      const dxChunk = chunk.centerX - playerPos.x;
      const dzChunk = chunk.centerZ - playerPos.z;
      const distChunkEdge = Math.max(
        0,
        Math.hypot(dxChunk, dzChunk) - chunk.halfSpan * 1.414
      );

      for (let i = 0; i < chunk.batches.length; i++) {
        const batch = chunk.batches[i];
        const isVisible = distChunkEdge <= batch.maxDistance;
        const castShadowNow =
          allowShadows &&
          batch.spec.castShadow &&
          distChunkEdge <= batch.shadowDistance;

        for (let m = 0; m < batch.meshes.length; m++) {
          batch.meshes[m].visible = isVisible;
          batch.meshes[m].castShadow = castShadowNow;
        }
        if (isVisible) visibleCount += batch.instanceCount;
        else culledCount += batch.instanceCount;
      }

      for (let i = 0; i < chunk.clonedProps.length; i++) {
        const prop = chunk.clonedProps[i];
        const dist = Math.hypot(
          prop.position.x - playerPos.x,
          prop.position.z - playerPos.z
        );
        const isVisible = dist <= prop.maxDistance;
        prop.group.visible = isVisible;
        if (isVisible) {
          visibleCount++;
          const castShadowNow =
            allowShadows &&
            prop.spec.castShadow &&
            dist <= prop.shadowDistance;
          for (let c = 0; c < prop.group.children.length; c++) {
            const child = prop.group.children[c] as THREE.Mesh;
            if (child.isMesh) {
              child.castShadow = castShadowNow;
            }
          }
        } else {
          culledCount++;
        }
      }
    }

    this.visibleInstances = visibleCount;
    this.culledInstances = culledCount;
  }

  private updateRestrainedEmissivePulse(): void {
    for (const template of this.templates.values()) {
      const amp = template.spec.emissive.pulseAmplitude;
      if (!template.spec.emissive.enabled || amp <= 0) continue;
      const wave = 1 + Math.sin(this.elapsedTime * 1.65) * amp;
      const cap = template.spec.emissive.maxEmissiveIntensity;
      for (let i = 0; i < template.primitives.length; i++) {
        const prim = template.primitives[i];
        if (!prim.isEmissive) continue;
        const std = prim.material as THREE.MeshStandardMaterial;
        std.emissiveIntensity = Math.min(cap, prim.baseEmissiveIntensity * wave);
      }
    }
  }

  private unmountChunk(chunkKey: string): void {
    const chunk = this.activeChunks.get(chunkKey);
    if (!chunk) return;
    for (let i = 0; i < chunk.batches.length; i++) {
      const batch = chunk.batches[i];
      for (let m = 0; m < batch.meshes.length; m++) {
        batch.meshes[m].dispose();
      }
    }
    this.group.remove(chunk.group);
    this.activeChunks.delete(chunkKey);
  }

  private clearAllChunks(): void {
    const keys = Array.from(this.activeChunks.keys());
    for (let i = 0; i < keys.length; i++) {
      this.unmountChunk(keys[i]);
    }
  }

  /**
   * Returns static colliders ONLY for environment assets explicitly configured
   * with `collision.mode === 'box'` (decorative rocks/crystals/props stay non-blocking).
   */
  public getStaticColliders(): StaticBoxCollider[] {
    if (this.disposed) return [];
    const out: StaticBoxCollider[] = [];
    for (const chunk of this.activeChunks.values()) {
      if (chunk.colliders.length > 0) {
        out.push(...chunk.colliders);
      }
    }
    return out;
  }

  public getActiveChunkPlacements(
    chunkKey?: string
  ): EnvironmentPlacementRecord[] {
    if (chunkKey) {
      return [...(this.activeChunks.get(chunkKey)?.placements ?? [])];
    }
    const out: EnvironmentPlacementRecord[] = [];
    for (const chunk of this.activeChunks.values()) {
      out.push(...chunk.placements);
    }
    return out;
  }

  public getDiagnostics(
    renderer?: THREE.WebGLRenderer | null
  ): EnvironmentDiagnosticsSnapshot {
    let totalInstances = 0;
    let instancedBatchCount = 0;
    let instancedInstanceCount = 0;
    let clonedInstanceCount = 0;
    let colliderCount = 0;
    let fallbackInstanceCount = 0;

    const perAssetCounts = new Map<string, number>();

    for (const chunk of this.activeChunks.values()) {
      colliderCount += chunk.colliders.length;
      for (let i = 0; i < chunk.batches.length; i++) {
        const b = chunk.batches[i];
        instancedBatchCount += b.meshes.length;
        instancedInstanceCount += b.instanceCount;
        totalInstances += b.instanceCount;
        if (b.usingFallback) fallbackInstanceCount += b.instanceCount;
        perAssetCounts.set(
          b.assetId,
          (perAssetCounts.get(b.assetId) ?? 0) + b.instanceCount
        );
      }
      for (let i = 0; i < chunk.clonedProps.length; i++) {
        const p = chunk.clonedProps[i];
        clonedInstanceCount++;
        totalInstances++;
        if (p.usingFallback) fallbackInstanceCount++;
        perAssetCounts.set(
          p.assetId,
          (perAssetCounts.get(p.assetId) ?? 0) + 1
        );
      }
    }

    let loadedAssetCount = 0;
    let failedAssetCount = 0;
    let estimatedGeoBytes = 0;
    const perAsset: EnvironmentAssetRuntimeEntry[] = [];

    for (const spec of NOVA7_ENVIRONMENT_ASSET_SPECS) {
      const tmpl = this.templates.get(spec.id);
      const loading = this.inflightLoads.has(spec.id);
      if (tmpl) {
        estimatedGeoBytes += tmpl.geometryBytes;
        if (tmpl.usingFallback) failedAssetCount++;
        else loadedAssetCount++;
        perAsset.push({
          assetId: spec.id,
          category: spec.category,
          state: tmpl.usingFallback ? 'fallback' : 'loaded',
          loadDurationMs: Number(tmpl.loadDurationMs.toFixed(1)),
          instanceCount: perAssetCounts.get(spec.id) ?? 0,
          triangleCount: tmpl.triangleCount,
          usingFallback: tmpl.usingFallback,
          lastError: tmpl.lastError,
        });
      } else {
        perAsset.push({
          assetId: spec.id,
          category: spec.category,
          state: loading ? 'loading' : 'idle',
          loadDurationMs: 0,
          instanceCount: perAssetCounts.get(spec.id) ?? 0,
          triangleCount: 0,
          usingFallback: false,
          lastError: null,
        });
      }
    }

    const loaderStats = this.assets.models.getStats();
    const avgLoad =
      this.loadDurationsMs.length > 0
        ? this.loadDurationsMs.reduce((a, b) => a + b, 0) /
          this.loadDurationsMs.length
        : 0;

    return {
      qualityProfile: this.qualityProfile,
      activeChunkCount: this.activeChunks.size,
      totalInstances,
      visibleInstances: this.visibleInstances,
      culledInstances: this.culledInstances,
      instancedBatchCount,
      instancedInstanceCount,
      clonedInstanceCount,
      colliderCount,
      loadedAssetCount,
      loadingAssetCount: this.inflightLoads.size,
      failedAssetCount,
      fallbackInstanceCount,
      cacheHits: loaderStats.cacheHits,
      cacheMisses: loaderStats.cacheMisses,
      estimatedGeometryMemoryBytes: estimatedGeoBytes,
      estimatedTextureMemoryBytes:
        this.materialProfiles.getEstimatedTextureMemoryBytes(),
      actualRendererDrawCalls: renderer ? renderer.info.render.calls : null,
      actualRendererTriangles: renderer ? renderer.info.render.triangles : null,
      averageLoadDurationMs: Number(avgLoad.toFixed(1)),
      perAsset,
    };
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.clearAllChunks();
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }

    for (const template of this.templates.values()) {
      for (const m of template.calibratedMaterials) {
        m.dispose();
      }
      for (const g of template.fallbackGeometries) {
        g.dispose();
      }
      template.loadedInstance?.dispose();
    }
    this.templates.clear();
    this.inflightLoads.clear();
    this.materialProfiles.dispose();
    this.chunkManager = null;
  }
}
