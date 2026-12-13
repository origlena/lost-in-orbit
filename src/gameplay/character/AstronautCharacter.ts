import * as THREE from 'three';
import { AnimationController } from '../../assets/AnimationController';
import { AssetManager } from '../../assets/AssetManager';
import { LoadedModelInstance, ModelLoadOptions } from '../../assets/ModelLoader';
import { PlayerState } from '../../engine/types';
import { OxygenWarningLevel } from '../survival/OxygenSystem';
import {
  AstronautAnimationSnapshot,
  AstronautAnimationStateMachine,
} from './AstronautAnimationState';
import {
  ASTRONAUT_MODEL_ASSET_ID,
  ASTRONAUT_MODEL_URL,
  AstronautActionTrigger,
} from './AstronautCharacterConfig';
import { AstronautSocketName } from './AstronautGlbBuilder';
import {
  AstronautRigValidationResult,
  validateAstronautRig,
} from './AstronautSkeletonValidator';
import {
  AstronautSurvivalVisualStatus,
  AstronautVisualController,
} from './AstronautVisualController';

export interface AstronautCharacterLoadOptions {
  assetId?: string;
  url?: string;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  timeoutMs?: number;
}

export interface AstronautCharacterLoadResult {
  ok: boolean;
  usedFallback: boolean;
  assetId: string;
  error: string | null;
  rigValidation: AstronautRigValidationResult | null;
}

export interface AstronautCharacterDiagnostics {
  loaded: boolean;
  usingFallback: boolean;
  loadStatus: 'fallback_active' | 'loading' | 'loaded_glb' | 'fallback_on_error';
  assetId: string;
  lastError: string | null;
  skinnedMeshCount: number;
  boneCount: number;
  socketNames: string[];
  boundsHeightMeters: number;
  availableClips: string[];
  animationState: AstronautAnimationSnapshot;
  visible: boolean;
  isDead: boolean;
}

/**
 * Production 3D Astronaut character system for LOST IN ORBIT 2.0.
 *
 * Replaces the legacy blocky placeholder with a rigged, skinned, multi-material
 * humanoid GLB character (`astronaut_nova7.glb`) loaded through `AssetManager`,
 * driven by `AnimationController` + `AstronautAnimationStateMachine`, and cleanly
 * decoupled from authoritative `PlayerController` / `VoxelPhysics` simulation.
 *
 * Preserves a lightweight procedural fallback rig until async asset loading finishes
 * (or if loading/validation fails in offline/error scenarios), ensuring zero
 * startup blocking and 100% compatibility with synchronous unit tests.
 */
export class AstronautCharacter {
  public readonly root: THREE.Group;

  private readonly visual: AstronautVisualController;
  private readonly animState = new AstronautAnimationStateMachine();

  // Lightweight procedural fallback hierarchy (hidden once GLB loads cleanly)
  private readonly fallbackRig = new THREE.Group();
  private readonly fallbackTorsoGroup = new THREE.Group();
  private readonly fallbackHelmetGroup = new THREE.Group();
  private readonly fallbackLeftLegPivot = new THREE.Group();
  private readonly fallbackRightLegPivot = new THREE.Group();
  private readonly fallbackLeftArmPivot = new THREE.Group();
  private readonly fallbackRightArmPivot = new THREE.Group();
  private readonly fallbackDisposables: Array<{ dispose: () => void }> = [];
  private readonly fallbackStatusMat: THREE.MeshStandardMaterial;

  private boundAssetManager: AssetManager | null = null;
  private loadedInstance: LoadedModelInstance | null = null;
  private animController: AnimationController | null = null;
  private rigValidation: AstronautRigValidationResult | null = null;
  private activeLoadPromise: Promise<AstronautCharacterLoadResult> | null = null;
  private loadStatus: AstronautCharacterDiagnostics['loadStatus'] = 'fallback_active';
  private loadedAssetId = ASTRONAUT_MODEL_ASSET_ID;
  private lastError: string | null = null;

  private gaitPhase = 0;
  private idleTime = 0;
  private interactTimer = 0;
  private damageTimer = 0;
  private visible = true;
  private isDead = false;
  private healthRatio = 1;
  private oxygenWarning: OxygenWarningLevel = 'none';
  private disposed = false;

  constructor(enableShadows: boolean) {
    this.visual = new AstronautVisualController(enableShadows);
    this.root = this.visual.root;

    // Build fallback visual hierarchy immediately so frame-0 & synchronous callers render cleanly
    this.fallbackStatusMat = this.buildProceduralFallbackRig(enableShadows);
    this.visual.setFallbackGroup(this.fallbackRig);
  }

  public async loadFromAssetManager(
    assetManager: AssetManager,
    options: AstronautCharacterLoadOptions = {}
  ): Promise<AstronautCharacterLoadResult> {
    if (this.disposed) {
      return {
        ok: false,
        usedFallback: true,
        assetId: options.assetId ?? ASTRONAUT_MODEL_ASSET_ID,
        error: 'AstronautCharacter disposed prior to load.',
        rigValidation: null,
      };
    }

    if (this.loadedInstance && !options.url && (!options.assetId || options.assetId === this.loadedAssetId)) {
      return {
        ok: true,
        usedFallback: false,
        assetId: this.loadedAssetId,
        error: null,
        rigValidation: this.rigValidation,
      };
    }

    if (this.activeLoadPromise) {
      return this.activeLoadPromise;
    }

    const assetId = options.assetId ?? ASTRONAUT_MODEL_ASSET_ID;
    this.loadedAssetId = assetId;
    this.loadStatus = 'loading';
    this.lastError = null;

    this.activeLoadPromise = this.performLoad(assetManager, assetId, options).finally(() => {
      this.activeLoadPromise = null;
    });
    return this.activeLoadPromise;
  }

  private async performLoad(
    assetManager: AssetManager,
    assetId: string,
    options: AstronautCharacterLoadOptions
  ): Promise<AstronautCharacterLoadResult> {
    try {
      const modelOptions: ModelLoadOptions = {
        id: assetId,
        fetchImpl: options.fetchImpl,
        maxRetries: options.maxRetries,
        timeoutMs: options.timeoutMs,
        validationThresholds: {
          maxTriangles: 60_000,
          maxMaterials: 16,
          requireAnimations: true,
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
            url: ASTRONAUT_MODEL_URL,
            category: 'character',
            version: '1.0.0',
            optional: true,
            preload: false,
            castShadow: true,
            receiveShadow: true,
            metadata: {
              author: 'NOVA-7 Character System',
              stage: '2.0C.2',
            },
          });
        }
        instance = await assetManager.loadModel(assetId, modelOptions);
      }

      if (this.disposed) {
        instance.dispose();
        return {
          ok: false,
          usedFallback: true,
          assetId,
          error: 'AstronautCharacter disposed during async load.',
          rigValidation: null,
        };
      }

      const rigVal = validateAstronautRig(instance.scene, instance.animations);
      if (!rigVal.valid) {
        instance.dispose();
        const reason = rigVal.errors.join(' | ') || 'Invalid astronaut skeleton/rig.';
        this.lastError = reason;
        this.loadStatus = 'fallback_on_error';
        return {
          ok: false,
          usedFallback: true,
          assetId,
          error: reason,
          rigValidation: rigVal,
        };
      }

      // Release prior instance cleanly if swapping models at runtime
      this.releaseLoadedInstance();

      const animCtrl = assetManager.createAnimationController(instance);
      this.boundAssetManager = assetManager;
      this.loadedInstance = instance;
      this.animController = animCtrl;
      this.rigValidation = rigVal;

      this.animState.bindController(animCtrl);
      this.visual.bindLoadedCharacter(instance.scene, rigVal.resolvedSockets);
      this.visual.setVisible(this.visible);
      this.loadStatus = 'loaded_glb';
      this.lastError = null;

      // Advance mixer 1 tick immediately so Idle pose settles cleanly on attach
      animCtrl.update(0.016);

      return {
        ok: true,
        usedFallback: false,
        assetId,
        error: null,
        rigValidation: rigVal,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.lastError = message;
      this.loadStatus = 'fallback_on_error';
      return {
        ok: false,
        usedFallback: true,
        assetId,
        error: message,
        rigValidation: null,
      };
    }
  }

  public triggerJumpSquash(): void {
    this.visual.triggerJumpSquash();
    this.animState.triggerJump();
  }

  public triggerLandSquash(impactSpeed: number): void {
    this.visual.triggerLandSquash(impactSpeed);
    this.animState.triggerLand(impactSpeed);
  }

  public triggerInteractAction(): void {
    this.interactTimer = 0.42;
    this.animState.triggerAction('interact');
  }

  public triggerAction(action: AstronautActionTrigger): void {
    this.interactTimer = action === 'scanner' ? 0.65 : 0.44;
    this.animState.triggerAction(action);
  }

  public triggerDamageReaction(): void {
    this.damageTimer = 0.42;
    this.visual.triggerDamageReaction();
  }

  public setSurvivalStatus(status: Partial<AstronautSurvivalVisualStatus>): void {
    if (status.healthRatio !== undefined) {
      this.healthRatio = THREE.MathUtils.clamp(status.healthRatio, 0, 1);
    }
    if (status.oxygenWarning !== undefined) {
      this.oxygenWarning = status.oxygenWarning;
    }
    if (status.isDead !== undefined) {
      this.isDead = status.isDead;
    }
    this.visual.setSurvivalStatus(status);
  }

  public setDeadState(dead: boolean): void {
    this.isDead = dead;
    this.visual.setSurvivalStatus({ isDead: dead });
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.visual.setVisible(visible);
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public getSocketObject(name: AstronautSocketName): THREE.Object3D | null {
    return this.visual.getSocketObject(name);
  }

  public attachToSocket(name: AstronautSocketName, obj: THREE.Object3D): boolean {
    return this.visual.attachToSocket(name, obj);
  }

  public detachFromSocket(name: AstronautSocketName, obj: THREE.Object3D): void {
    this.visual.detachFromSocket(name, obj);
  }

  public sync(
    state: PlayerState,
    dt: number,
    distanceMovedXZ: number,
    groundBelowY: number
  ): void {
    if (this.disposed) return;

    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0.016;
    this.idleTime += safeDt;
    if (this.interactTimer > 0) {
      this.interactTimer = Math.max(0, this.interactTimer - safeDt);
    }
    if (this.damageTimer > 0) {
      this.damageTimer = Math.max(0, this.damageTimer - safeDt);
    }

    // Resolve animation state transitions cleanly (whether GLB is loaded or pending)
    this.animState.update(safeDt, {
      grounded: state.grounded,
      isMoving: state.isMoving,
      horizontalSpeed: state.horizontalSpeed,
      verticalVelocity: state.velocity.y,
      isDead: this.isDead,
      healthRatio: this.healthRatio,
      oxygenWarning: this.oxygenWarning,
    });

    // If fallback rig is still visible, keep its articulated limbs animated cleanly
    if (!this.visual.hasLoadedCharacter()) {
      this.syncProceduralFallbackRig(state, safeDt, distanceMovedXZ);
    }

    // Sync world root, contact shadow, squash/stretch, head pitch, and status indicators
    this.visual.sync(state, safeDt, groundBelowY, this.fallbackStatusMat);
  }

  public getDiagnostics(): AstronautCharacterDiagnostics {
    return {
      loaded: this.loadedInstance !== null,
      usingFallback: this.loadedInstance === null,
      loadStatus: this.loadStatus,
      assetId: this.loadedAssetId,
      lastError: this.lastError,
      skinnedMeshCount: this.rigValidation?.skinnedMeshCount ?? 0,
      boneCount: this.rigValidation?.boneCount ?? 0,
      socketNames: this.rigValidation
        ? Array.from(this.rigValidation.resolvedSockets.keys())
        : [],
      boundsHeightMeters: this.rigValidation?.heightMeters ?? 1.76,
      availableClips: this.animController
        ? [...this.animController.getClipNames()]
        : [],
      animationState: this.animState.getSnapshot(),
      visible: this.visible,
      isDead: this.isDead,
    };
  }

  private releaseLoadedInstance(): void {
    this.animState.bindController(null);
    if (this.animController) {
      if (this.boundAssetManager && !this.boundAssetManager.isDisposed()) {
        this.boundAssetManager.removeAnimationController(this.animController);
      } else {
        this.animController.dispose();
      }
      this.animController = null;
    }
    if (this.loadedInstance) {
      this.loadedInstance.scene.parent?.remove(this.loadedInstance.scene);
      this.loadedInstance.dispose();
      this.loadedInstance = null;
    }
    this.rigValidation = null;
  }

  public dispose(scene: THREE.Scene): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseLoadedInstance();
    this.visual.dispose(scene);
    for (const d of this.fallbackDisposables) {
      d.dispose();
    }
    this.fallbackDisposables.length = 0;
  }

  // ------------------------------------------------------------------
  // Lightweight sculptural fallback rig (used synchronously before GLB
  // finishes loading or if GLB load/validation fails in error tests)
  // ------------------------------------------------------------------
  private buildProceduralFallbackRig(enableShadows: boolean): THREE.MeshStandardMaterial {
    this.fallbackRig.name = 'AstronautProceduralFallback';

    const suitWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf8,
      roughness: 0.62,
      metalness: 0.08,
    });
    const suitJointMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.78,
      metalness: 0.22,
    });
    const orangeAccentMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.45,
      metalness: 0.18,
    });
    const packAlloyMat = new THREE.MeshStandardMaterial({
      color: 0x8d9bb5,
      roughness: 0.34,
      metalness: 0.72,
    });
    const visorGoldMat = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.10,
      metalness: 0.94,
    });
    const statusStripMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });

    this.fallbackDisposables.push(
      suitWhiteMat,
      suitJointMat,
      orangeAccentMat,
      packAlloyMat,
      visorGoldMat,
      statusStripMat
    );

    const thighGeo = new THREE.CapsuleGeometry(0.082, 0.32, 6, 10);
    const bootGeo = new THREE.CapsuleGeometry(0.082, 0.10, 6, 10);
    const kneeBandGeo = new THREE.CylinderGeometry(0.086, 0.086, 0.075, 10);
    this.fallbackDisposables.push(thighGeo, bootGeo, kneeBandGeo);

    const buildLeg = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.72, 0);
      const legMesh = new THREE.Mesh(thighGeo, suitWhiteMat);
      legMesh.position.set(0, -0.27, 0);
      legMesh.castShadow = enableShadows;
      legMesh.receiveShadow = true;
      pivot.add(legMesh);

      const knee = new THREE.Mesh(kneeBandGeo, orangeAccentMat);
      knee.position.set(0, -0.28, 0);
      pivot.add(knee);

      const boot = new THREE.Mesh(bootGeo, suitJointMat);
      boot.position.set(0, -0.60, -0.025);
      boot.scale.set(1.0, 1.0, 1.35);
      boot.castShadow = enableShadows;
      boot.receiveShadow = true;
      pivot.add(boot);

      this.fallbackRig.add(pivot);
    };
    buildLeg(this.fallbackLeftLegPivot, -0.13);
    buildLeg(this.fallbackRightLegPivot, 0.13);

    this.fallbackTorsoGroup.position.set(0, 0.76, 0);
    this.fallbackRig.add(this.fallbackTorsoGroup);

    const pelvisGeo = new THREE.CylinderGeometry(0.19, 0.17, 0.14, 12);
    const pelvis = new THREE.Mesh(pelvisGeo, suitJointMat);
    pelvis.position.y = 0.04;
    pelvis.scale.set(1.05, 1.0, 0.75);
    this.fallbackTorsoGroup.add(pelvis);

    const chestGeo = new THREE.CapsuleGeometry(0.20, 0.28, 6, 12);
    const chest = new THREE.Mesh(chestGeo, suitWhiteMat);
    chest.position.y = 0.34;
    chest.scale.set(1.08, 1.0, 0.72);
    chest.castShadow = enableShadows;
    chest.receiveShadow = true;
    this.fallbackTorsoGroup.add(chest);

    const packGeo = new THREE.CapsuleGeometry(0.16, 0.24, 6, 10);
    const pack = new THREE.Mesh(packGeo, packAlloyMat);
    pack.position.set(0, 0.36, 0.20);
    pack.scale.set(1.1, 1.0, 0.65);
    pack.castShadow = enableShadows;
    this.fallbackTorsoGroup.add(pack);

    const statusGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8);
    const statusBar = new THREE.Mesh(statusGeo, statusStripMat);
    statusBar.position.set(0, 0.50, 0.28);
    statusBar.rotation.z = Math.PI / 2;
    this.fallbackTorsoGroup.add(statusBar);

    this.fallbackDisposables.push(pelvisGeo, chestGeo, packGeo, statusGeo);

    const armGeo = new THREE.CapsuleGeometry(0.065, 0.34, 6, 10);
    const gloveGeo = new THREE.SphereGeometry(0.068, 10, 8);
    this.fallbackDisposables.push(armGeo, gloveGeo);

    const buildArm = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.56, 0);
      const arm = new THREE.Mesh(armGeo, suitWhiteMat);
      arm.position.set(0, -0.24, 0);
      arm.castShadow = enableShadows;
      pivot.add(arm);

      const glove = new THREE.Mesh(gloveGeo, suitJointMat);
      glove.position.set(0, -0.48, 0);
      pivot.add(glove);
      this.fallbackTorsoGroup.add(pivot);
    };
    buildArm(this.fallbackLeftArmPivot, -0.30);
    buildArm(this.fallbackRightArmPivot, 0.30);

    this.fallbackHelmetGroup.position.set(0, 0.66, 0);
    this.fallbackTorsoGroup.add(this.fallbackHelmetGroup);

    const helmetGeo = new THREE.SphereGeometry(0.18, 16, 12);
    const helmet = new THREE.Mesh(helmetGeo, suitWhiteMat);
    helmet.position.y = 0.18;
    helmet.castShadow = enableShadows;
    this.fallbackHelmetGroup.add(helmet);

    const visorGeo = new THREE.SphereGeometry(
      0.165,
      14,
      10,
      Math.PI * 0.62,
      Math.PI * 0.76,
      Math.PI * 0.22,
      Math.PI * 0.5
    );
    const visor = new THREE.Mesh(visorGeo, visorGoldMat);
    visor.position.set(0, 0.18, -0.032);
    visor.rotation.y = Math.PI * 0.5;
    this.fallbackHelmetGroup.add(visor);
    this.fallbackDisposables.push(helmetGeo, visorGeo);

    return statusStripMat;
  }

  private syncProceduralFallbackRig(
    state: PlayerState,
    dt: number,
    distanceMovedXZ: number
  ): void {
    if (this.isDead) {
      const sl = 1 - Math.exp(-8 * dt);
      this.fallbackLeftArmPivot.rotation.x += (0.5 - this.fallbackLeftArmPivot.rotation.x) * sl;
      this.fallbackRightArmPivot.rotation.x += (0.45 - this.fallbackRightArmPivot.rotation.x) * sl;
      return;
    }

    if (!state.grounded) {
      const airborneBlend = 1 - Math.exp(-10 * dt);
      this.fallbackLeftLegPivot.rotation.x += (0.35 - this.fallbackLeftLegPivot.rotation.x) * airborneBlend;
      this.fallbackRightLegPivot.rotation.x += (-0.28 - this.fallbackRightLegPivot.rotation.x) * airborneBlend;
      this.fallbackLeftArmPivot.rotation.x += (0.45 - this.fallbackLeftArmPivot.rotation.x) * airborneBlend;
      this.fallbackRightArmPivot.rotation.x += (0.45 - this.fallbackRightArmPivot.rotation.x) * airborneBlend;
      this.fallbackTorsoGroup.position.y = 0.76;
    } else if (state.isMoving) {
      this.gaitPhase += distanceMovedXZ * 3.1;
      const swing =
        Math.sin(this.gaitPhase) * Math.min(0.75, 0.35 + state.horizontalSpeed * 0.055);
      this.fallbackLeftLegPivot.rotation.x = swing;
      this.fallbackRightLegPivot.rotation.x = -swing;
      this.fallbackLeftArmPivot.rotation.x = -swing * 0.78;
      this.fallbackRightArmPivot.rotation.x = swing * 0.78;
      this.fallbackTorsoGroup.position.y = 0.76 + Math.abs(Math.cos(this.gaitPhase)) * 0.032;
    } else {
      const relax = 1 - Math.exp(-10 * dt);
      this.fallbackLeftLegPivot.rotation.x *= 1 - relax;
      this.fallbackRightLegPivot.rotation.x *= 1 - relax;
      this.fallbackLeftArmPivot.rotation.x *= 1 - relax;
      this.fallbackRightArmPivot.rotation.x *= 1 - relax;
      this.fallbackTorsoGroup.position.y = 0.76 + Math.sin(this.idleTime * 2.1) * 0.01;
    }

    if (this.interactTimer > 0) {
      const reach = Math.sin((this.interactTimer / 0.42) * Math.PI);
      this.fallbackRightArmPivot.rotation.x = 1.15 * reach;
    }

    this.fallbackHelmetGroup.rotation.x = THREE.MathUtils.clamp(state.pitch * 0.35, -0.35, 0.35);
  }
}
