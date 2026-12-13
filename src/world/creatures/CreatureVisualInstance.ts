/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { AnimationController } from '../../assets/AnimationController';
import { AssetManager } from '../../assets/AssetManager';
import { LoadedModelInstance, ModelLoadOptions } from '../../assets/ModelLoader';
import { CreatureAnimationStateMachine } from '../../gameplay/creatures/CreatureAnimationState';
import {
  CreatureRigValidationResult,
  validateCreatureRig,
} from '../../gameplay/creatures/CreatureRigValidator';
import {
  CreatureInstance,
  CreatureState,
  SpeciesId,
} from '../../gameplay/creatures/CreatureTypes';
import {
  CreatureVisualSpec,
  getCreatureVisualSpec,
} from '../../gameplay/creatures/CreatureVisualConfig';

export type CreatureLoadStatus =
  | 'fallback_active'
  | 'loading'
  | 'loaded_glb'
  | 'fallback_on_error';

export interface CreatureVisualInstanceDiagnostics {
  id: string;
  speciesId: SpeciesId;
  assetId: string;
  loadStatus: CreatureLoadStatus;
  usingFallback: boolean;
  activeClip: string | null;
  availableClips: string[];
  boneCount: number;
  skinnedMeshCount: number;
  aiState: CreatureState;
  position: { x: number; y: number; z: number };
  scale: number;
  lastError: string | null;
  missingClipWarnings: string[];
}

export interface CreatureVisualLoadOptions {
  assetId?: string;
  url?: string;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  timeoutMs?: number;
}

// Shared contact-shadow disc resources across all grounded creature instances
let sharedShadowGeo: THREE.CircleGeometry | null = null;
let sharedShadowBaseMat: THREE.MeshBasicMaterial | null = null;

function getSharedContactShadowGeometry(): THREE.CircleGeometry {
  if (!sharedShadowGeo) {
    sharedShadowGeo = new THREE.CircleGeometry(1, 18);
    sharedShadowGeo.rotateX(-Math.PI / 2);
  }
  return sharedShadowGeo;
}

function createContactShadowMaterial(): THREE.MeshBasicMaterial {
  if (!sharedShadowBaseMat) {
    sharedShadowBaseMat = new THREE.MeshBasicMaterial({
      color: 0x050b16,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }
  return sharedShadowBaseMat.clone();
}

/**
 * Manages the visual presentation, async GLB lifecycle, AnimationController
 * playback, emissive modulation, contact shadow, and documented procedural
 * fallback for a single NOVA-7 creature instance.
 */
export class CreatureVisualInstance {
  public readonly id: string;
  public readonly speciesId: SpeciesId;
  public readonly root = new THREE.Group();

  private readonly spec: CreatureVisualSpec;
  private readonly animState: CreatureAnimationStateMachine;
  private readonly modelContainer = new THREE.Group();
  private readonly fallbackGroup = new THREE.Group();
  private readonly fallbackDisposables: Array<{ dispose: () => void }> = [];
  private readonly fallbackAnimRefs: {
    pulseMat?: THREE.MeshStandardMaterial;
    wings?: THREE.Object3D[];
    tentacles?: THREE.Object3D[];
    spines?: THREE.Object3D[];
  } = {};

  private contactShadowMesh: THREE.Mesh | null = null;
  private contactShadowMat: THREE.MeshBasicMaterial | null = null;

  private boundAssetManager: AssetManager | null = null;
  private loadedInstance: LoadedModelInstance | null = null;
  private animController: AnimationController | null = null;
  private rigValidation: CreatureRigValidationResult | null = null;
  private clonedEmissiveMaterials: Array<{
    material: THREE.MeshStandardMaterial;
    baseIntensity: number;
  }> = [];

  private loadStatus: CreatureLoadStatus = 'fallback_active';
  private lastError: string | null = null;
  private lastAiState: CreatureState = CreatureState.IDLE;
  private lastScale = 1.0;
  private activeLoadPromise: Promise<boolean> | null = null;
  private disposed = false;

  constructor(
    creature: CreatureInstance,
    assetManager?: AssetManager,
    loadOptions?: CreatureVisualLoadOptions
  ) {
    this.id = creature.id;
    this.speciesId = creature.speciesId;
    this.spec = getCreatureVisualSpec(creature.speciesId);
    this.animState = new CreatureAnimationStateMachine(creature.speciesId);

    this.root.name = `CreatureVisual_${creature.speciesId}_${creature.id}`;
    this.modelContainer.name = 'LoadedGlbContainer';
    this.fallbackGroup.name = 'ProceduralFallbackContainer';

    this.root.add(this.modelContainer);
    this.root.add(this.fallbackGroup);

    this.buildProceduralFallback();

    if (this.spec.useContactShadow) {
      this.contactShadowMat = createContactShadowMaterial();
      this.contactShadowMesh = new THREE.Mesh(
        getSharedContactShadowGeometry(),
        this.contactShadowMat
      );
      this.contactShadowMesh.position.y = 0.025;
      this.contactShadowMesh.scale.setScalar(this.spec.contactShadowRadius);
      this.contactShadowMesh.receiveShadow = false;
      this.contactShadowMesh.castShadow = false;
      this.contactShadowMesh.frustumCulled = true;
      this.root.add(this.contactShadowMesh);
    }

    this.syncTransform(creature);

    if (assetManager) {
      void this.loadFromAssetManager(assetManager, loadOptions);
    }
  }

  public async loadFromAssetManager(
    assetManager: AssetManager,
    options: CreatureVisualLoadOptions = {}
  ): Promise<boolean> {
    if (this.disposed) return false;
    if (this.loadedInstance) return true;
    if (this.activeLoadPromise) return this.activeLoadPromise;

    this.loadStatus = 'loading';
    this.lastError = null;

    this.activeLoadPromise = this.performAsyncLoad(assetManager, options).finally(() => {
      this.activeLoadPromise = null;
    });
    return this.activeLoadPromise;
  }

  public getLoadPromise(): Promise<boolean> | null {
    return this.activeLoadPromise;
  }

  private async performAsyncLoad(
    assetManager: AssetManager,
    options: CreatureVisualLoadOptions
  ): Promise<boolean> {
    const assetId = options.assetId ?? this.spec.assetId;
    try {
      const modelOptions: ModelLoadOptions = {
        id: assetId,
        fetchImpl: options.fetchImpl,
        maxRetries: options.maxRetries ?? 1,
        timeoutMs: options.timeoutMs ?? 15_000,
        castShadow: true,
        receiveShadow: true,
        validationThresholds: {
          maxTriangles: 35_000,
          maxMaterials: 12,
          requireAnimations: false,
        },
        strictValidation: true,
      };

      let instance: LoadedModelInstance;
      if (options.url) {
        instance = await assetManager.loadModelFromUrl(options.url, modelOptions);
      } else {
        if (!assetManager.registry.hasModel(assetId)) {
          assetManager.registerModel({
            id: assetId,
            url: this.spec.url,
            category: 'creature',
            type: 'glb',
            version: '1.0.0',
            optional: true,
            preload: false,
            estimatedMemoryBytes: this.spec.estimatedMemoryBytes,
            castShadow: true,
            receiveShadow: true,
          });
        }
        instance = await assetManager.loadModel(assetId, modelOptions);
      }

      if (this.disposed) {
        instance.dispose();
        return false;
      }

      const validation = validateCreatureRig(
        this.speciesId,
        instance.scene,
        instance.animations
      );
      if (!validation.valid) {
        instance.dispose();
        this.lastError = validation.errors.join(' | ');
        this.loadStatus = 'fallback_on_error';
        return false;
      }

      // Configure frustum culling safely & clone only dynamic emissive materials
      // (sharing all base armor/hide materials directly from template cache)
      const emissiveNames = new Set(
        this.spec.emissiveMaterialNames.map((n) => n.toLowerCase())
      );
      instance.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = true;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh && mesh.geometry) {
          if (!mesh.geometry.boundingSphere) {
            mesh.geometry.computeBoundingSphere();
          }
          if (mesh.geometry.boundingSphere) {
            // Generous sphere radius avoids animation pose popping at screen edges
            mesh.geometry.boundingSphere.radius = Math.max(
              mesh.geometry.boundingSphere.radius,
              this.spec.maxBoundsSpan * 0.65
            );
          }
        }
        const rawMat = mesh.material;
        if (rawMat && !Array.isArray(rawMat)) {
          const std = rawMat as THREE.MeshStandardMaterial;
          if (
            std.isMeshStandardMaterial &&
            std.name &&
            emissiveNames.has(std.name.toLowerCase())
          ) {
            const cloned = std.clone();
            mesh.material = cloned;
            this.clonedEmissiveMaterials.push({
              material: cloned,
              baseIntensity: cloned.emissiveIntensity || 1.0,
            });
          }
        }
      });

      const animCtrl = assetManager.createAnimationController(instance);
      this.boundAssetManager = assetManager;
      this.loadedInstance = instance;
      this.animController = animCtrl;
      this.rigValidation = validation;

      this.modelContainer.add(instance.scene);
      this.fallbackGroup.visible = false;
      this.loadStatus = 'loaded_glb';
      this.lastError = null;

      // Play species default clip immediately so pose settles on attach
      const defaultClip =
        animCtrl.findClipName(this.spec.defaultIdleClip) ??
        animCtrl.getClipNames()[0] ??
        null;
      if (defaultClip) {
        animCtrl.play(defaultClip, { fadeDuration: 0.05 });
        animCtrl.update(0.016);
      }

      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.loadStatus = 'fallback_on_error';
      return false;
    }
  }

  public update(creature: CreatureInstance, dt: number): void {
    if (this.disposed) return;

    this.lastAiState = creature.state;
    this.lastScale = creature.scale;
    this.syncTransform(creature);

    // Update contact shadow visibility/opacity cleanly for grounded/burrowing creatures
    if (this.contactShadowMesh && this.contactShadowMat) {
      const visible = creature.burrowDepth < 0.75;
      this.contactShadowMesh.visible = visible;
      if (visible) {
        this.contactShadowMat.opacity = Math.max(
          0,
          0.34 * (1 - creature.burrowDepth / 0.75)
        );
      }
    }

    if (this.loadedInstance && this.animController) {
      const ctrl = this.animController;
      const decision = this.animState.evaluate(creature, dt, (name) =>
        ctrl.findClipName(name)
      );

      if (decision.resolvedClip) {
        ctrl.play(decision.resolvedClip, {
          fadeDuration: decision.fadeDuration,
          timeScale: decision.timeScale,
          loop: decision.loopMode,
          clampWhenFinished: decision.clampWhenFinished,
        });
      }

      // Dynamic bioluminescent modulation without per-frame allocations
      for (let i = 0; i < this.clonedEmissiveMaterials.length; i++) {
        const entry = this.clonedEmissiveMaterials[i];
        entry.material.emissiveIntensity =
          entry.baseIntensity * decision.emissiveIntensityMultiplier;
      }
      return;
    }

    // Lightweight procedural fallback animation while loading or on asset error
    this.updateFallbackAnimation(creature);
  }

  private syncTransform(creature: CreatureInstance): void {
    this.root.position.set(
      creature.position.x,
      creature.position.y,
      creature.position.z
    );
    this.root.rotation.set(creature.pitch, creature.yaw, 0, 'YXZ');
    this.root.scale.setScalar(creature.scale);
  }

  private updateFallbackAnimation(creature: CreatureInstance): void {
    const t = creature.animTime;
    const isDefending = creature.state === CreatureState.DEFEND;

    if (this.speciesId === SpeciesId.GLIMMER) {
      this.fallbackGroup.rotation.y = t * 0.65;
    }
    if (this.fallbackAnimRefs.pulseMat) {
      this.fallbackAnimRefs.pulseMat.emissiveIntensity = isDefending
        ? 1.7
        : 0.75 + Math.sin(t * 3.5) * 0.3;
    }
    if (this.fallbackAnimRefs.wings) {
      const flap = Math.sin(t * 2.6) * 0.3;
      if (this.fallbackAnimRefs.wings[0]) {
        this.fallbackAnimRefs.wings[0].rotation.z = flap;
      }
      if (this.fallbackAnimRefs.wings[1]) {
        this.fallbackAnimRefs.wings[1].rotation.z = -flap;
      }
    }
    if (this.fallbackAnimRefs.tentacles) {
      for (let i = 0; i < this.fallbackAnimRefs.tentacles.length; i++) {
        this.fallbackAnimRefs.tentacles[i].rotation.z = Math.sin(t * 2.2 + i) * 0.25;
      }
    }
    if (this.fallbackAnimRefs.spines) {
      const angle = isDefending ? -0.35 : 0;
      for (let i = 0; i < this.fallbackAnimRefs.spines.length; i++) {
        this.fallbackAnimRefs.spines[i].rotation.x = angle;
      }
    }
  }

  /**
   * Documented lightweight procedural visual fallback rendered only while async
   * GLB loading is in flight or when an asset is missing/invalid.
   */
  private buildProceduralFallback(): void {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.fallbackDisposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.fallbackDisposables.push(m);
      return m;
    };

    switch (this.speciesId) {
      case SpeciesId.GLIMMER: {
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.9,
            roughness: 0.15,
            transparent: true,
            opacity: 0.82,
          })
        );
        this.fallbackAnimRefs.pulseMat = mat;
        this.fallbackGroup.add(new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), mat));
        break;
      }
      case SpeciesId.FROST_CRAWLER: {
        const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
        const spineMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x3b82f6, emissiveIntensity: 0.5 })
        );
        this.fallbackAnimRefs.pulseMat = spineMat;
        const body = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.42, 1)), bodyMat);
        body.scale.set(1.0, 0.45, 1.3);
        body.position.y = 0.24;
        this.fallbackGroup.add(body);
        const spine = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.08, 0.34, 5)), spineMat);
        spine.position.set(0, 0.42, 0);
        this.fallbackGroup.add(spine);
        this.fallbackAnimRefs.spines = [spine];
        break;
      }
      case SpeciesId.ECHO_STALKER: {
        const hideMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }));
        const crestMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.9 })
        );
        this.fallbackAnimRefs.pulseMat = crestMat;
        const torso = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.32, 1)), hideMat);
        torso.scale.set(0.75, 0.7, 1.6);
        torso.position.y = 0.48;
        const crest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.20, 0)), crestMat);
        crest.position.set(0, 0.66, 0.48);
        this.fallbackGroup.add(torso, crest);
        break;
      }
      case SpeciesId.CRYSTAL_GUARDIAN: {
        const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
        const amberMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.8 })
        );
        this.fallbackAnimRefs.pulseMat = amberMat;
        const hull = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.82, 0)), rockMat);
        hull.position.y = 0.92;
        const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.95, 5)), amberMat);
        spire.position.set(0, 1.75, -0.1);
        this.fallbackGroup.add(hull, spire);
        this.fallbackAnimRefs.spines = [spire];
        break;
      }
      case SpeciesId.AETHER_DRIFTER: {
        const bellMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x10b981,
            emissiveIntensity: 0.7,
            transparent: true,
            opacity: 0.78,
          })
        );
        this.fallbackAnimRefs.pulseMat = bellMat;
        const bell = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.58, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
          bellMat
        );
        bell.position.y = 0.28;
        this.fallbackGroup.add(bell);
        const tentGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.01, 0.95, 5));
        this.fallbackAnimRefs.tentacles = [];
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const t = new THREE.Mesh(tentGeo, bellMat);
          t.position.set(Math.cos(a) * 0.3, -0.35, Math.sin(a) * 0.3);
          this.fallbackGroup.add(t);
          this.fallbackAnimRefs.tentacles.push(t);
        }
        break;
      }
      case SpeciesId.BURROWER: {
        const shellMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 }));
        const clawMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.5 })
        );
        this.fallbackAnimRefs.pulseMat = clawMat;
        const hull = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.32, 1)), shellMat);
        hull.scale.set(0.95, 0.65, 1.3);
        hull.position.y = 0.22;
        const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.26, 5)), clawMat);
        snout.rotation.x = Math.PI / 2;
        snout.position.set(0, 0.2, 0.44);
        this.fallbackGroup.add(hull, snout);
        break;
      }
      case SpeciesId.SKY_RAY: {
        const wingMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.5 })
        );
        this.fallbackAnimRefs.pulseMat = wingMat;
        const wingGeo = trackGeo(new THREE.ConeGeometry(0.75, 1.6, 3));
        const wingL = new THREE.Mesh(wingGeo, wingMat);
        wingL.rotation.z = -Math.PI / 2;
        wingL.scale.set(0.12, 1.0, 0.9);
        wingL.position.set(0.85, 0, 0);
        const wingR = new THREE.Mesh(wingGeo, wingMat);
        wingR.rotation.z = Math.PI / 2;
        wingR.scale.set(0.12, 1.0, 0.9);
        wingR.position.set(-0.85, 0, 0);
        this.fallbackGroup.add(wingL, wingR);
        this.fallbackAnimRefs.wings = [wingL, wingR];
        break;
      }
      case SpeciesId.THE_ANCIENT: {
        const hullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.5 }));
        const coreMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2 })
        );
        this.fallbackAnimRefs.pulseMat = coreMat;
        const body = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(1.5, 1)), hullMat);
        body.scale.set(1.0, 0.8, 3.2);
        const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.45, 2.0, 6)), coreMat);
        spire.position.set(0, 1.7, 0);
        this.fallbackGroup.add(body, spire);
        break;
      }
    }
  }

  public isLoadedFromGlb(): boolean {
    return this.loadStatus === 'loaded_glb' && this.loadedInstance !== null;
  }

  public getDiagnostics(): CreatureVisualInstanceDiagnostics {
    return {
      id: this.id,
      speciesId: this.speciesId,
      assetId: this.spec.assetId,
      loadStatus: this.loadStatus,
      usingFallback: !this.isLoadedFromGlb(),
      activeClip: this.animController?.getActiveClipName() ?? null,
      availableClips: this.animController
        ? Array.from(this.animController.getClipNames())
        : [],
      boneCount: this.rigValidation?.boneCount ?? 0,
      skinnedMeshCount: this.rigValidation?.skinnedMeshCount ?? 0,
      aiState: this.lastAiState,
      position: {
        x: Number(this.root.position.x.toFixed(2)),
        y: Number(this.root.position.y.toFixed(2)),
        z: Number(this.root.position.z.toFixed(2)),
      },
      scale: this.lastScale,
      lastError: this.lastError,
      missingClipWarnings: Array.from(this.animState.getMissingClipWarnings()),
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.animController) {
      if (this.boundAssetManager && !this.boundAssetManager.isDisposed()) {
        this.boundAssetManager.removeAnimationController(this.animController);
      } else {
        this.animController.dispose();
      }
      this.animController = null;
    }

    for (const entry of this.clonedEmissiveMaterials) {
      entry.material.dispose();
    }
    this.clonedEmissiveMaterials.length = 0;

    if (this.loadedInstance) {
      this.modelContainer.remove(this.loadedInstance.scene);
      this.loadedInstance.dispose();
      this.loadedInstance = null;
    }

    if (this.contactShadowMat) {
      this.contactShadowMat.dispose();
      this.contactShadowMat = null;
    }
    this.contactShadowMesh = null;

    for (const item of this.fallbackDisposables) {
      item.dispose();
    }
    this.fallbackDisposables.length = 0;

    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
    this.boundAssetManager = null;
  }
}
