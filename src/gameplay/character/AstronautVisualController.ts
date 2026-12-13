import * as THREE from 'three';
import { PlayerState } from '../../engine/types';
import { OxygenWarningLevel } from '../survival/OxygenSystem';
import { createContactShadowTexture } from '../../world/ProceduralTextures';
import { AstronautSocketName } from './AstronautGlbBuilder';

export interface AstronautSurvivalVisualStatus {
  healthRatio: number; // 0..1
  oxygenWarning: OxygenWarningLevel;
  isDead: boolean;
}

/**
 * Coordinates the visual presentation of the 3D astronaut character without touching
 * authoritative physics `PlayerState`:
 *   - root world position & bodyYaw alignment
 *   - dynamic terrain contact shadow height & fade
 *   - jump/land/damage squash-and-stretch damping
 *   - subtle head-bone pitch look offset
 *   - survival state suit telemetry indicator color (cyan / amber / warning pulse / crimson)
 *   - socket attachment management
 */
export class AstronautVisualController {
  public readonly root = new THREE.Group();
  public readonly bodyAnchor = new THREE.Group();
  public readonly contactShadow: THREE.Mesh;

  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private loadedScene: THREE.Object3D | null = null;
  private fallbackGroup: THREE.Object3D | null = null;
  private neckBone: THREE.Object3D | null = null;
  private statusMaterials: THREE.MeshStandardMaterial[] = [];
  private sockets = new Map<AstronautSocketName, THREE.Object3D>();
  private attachments = new Map<AstronautSocketName, THREE.Object3D[]>();

  private scaleX = 1;
  private scaleY = 1;
  private damageTimer = 0;
  private elapsed = 0;
  private survivalStatus: AstronautSurvivalVisualStatus = {
    healthRatio: 1,
    oxygenWarning: 'none',
    isDead: false,
  };
  private bodyVisible = true;
  private shadowsEnabled = true;

  constructor(enableShadows: boolean) {
    this.shadowsEnabled = enableShadows;
    this.root.name = 'AstronautVisualRoot';
    this.bodyAnchor.name = 'AstronautBodyAnchor';

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(0.55, 20);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.contactShadow.name = 'AstronautContactShadow';
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.025;

    this.root.add(this.contactShadow, this.bodyAnchor);
    this.disposables.push(shadowTex, shadowGeo, this.shadowMat);
  }

  public setFallbackGroup(group: THREE.Object3D): void {
    this.fallbackGroup = group;
    this.bodyAnchor.add(group);
    if (this.loadedScene) {
      group.visible = false;
    }
  }

  public bindLoadedCharacter(
    sceneRoot: THREE.Object3D,
    resolvedSockets: Map<AstronautSocketName, THREE.Object3D>
  ): void {
    if (this.loadedScene && this.loadedScene !== sceneRoot) {
      this.bodyAnchor.remove(this.loadedScene);
    }

    this.loadedScene = sceneRoot;
    this.sockets = new Map(resolvedSockets);
    this.statusMaterials = [];
    this.neckBone =
      sceneRoot.getObjectByName('Neck') ??
      sceneRoot.getObjectByName('Head') ??
      null;

    sceneRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = this.shadowsEnabled;
      mesh.receiveShadow = true;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i] as THREE.MeshStandardMaterial;
        if (!m) continue;
        if (m.name === 'EvaStatusCyan' && !this.statusMaterials.includes(m)) {
          this.statusMaterials.push(m);
        }
      }
    });

    this.bodyAnchor.add(sceneRoot);
    if (this.fallbackGroup) {
      this.fallbackGroup.visible = false;
    }

    // Re-attach any mounted props onto the newly bound real sockets
    for (const [socketName, objs] of this.attachments.entries()) {
      const target = this.sockets.get(socketName);
      if (target) {
        for (const obj of objs) {
          target.add(obj);
        }
      }
    }

    this.applyVisibility();
  }

  public hasLoadedCharacter(): boolean {
    return this.loadedScene !== null;
  }

  public getSocketObject(name: AstronautSocketName): THREE.Object3D | null {
    return this.sockets.get(name) ?? null;
  }

  public attachToSocket(name: AstronautSocketName, obj: THREE.Object3D): boolean {
    const list = this.attachments.get(name) ?? [];
    if (!list.includes(obj)) {
      list.push(obj);
      this.attachments.set(name, list);
    }
    const target = this.sockets.get(name);
    if (!target) {
      this.bodyAnchor.add(obj);
      return false;
    }
    target.add(obj);
    return true;
  }

  public detachFromSocket(name: AstronautSocketName, obj: THREE.Object3D): void {
    obj.parent?.remove(obj);
    const list = this.attachments.get(name);
    if (!list) return;
    const idx = list.indexOf(obj);
    if (idx !== -1) list.splice(idx, 1);
  }

  public setVisible(visible: boolean): void {
    this.bodyVisible = visible;
    this.applyVisibility();
  }

  public triggerJumpSquash(): void {
    this.scaleX = 0.90;
    this.scaleY = 1.11;
  }

  public triggerLandSquash(impactSpeed: number): void {
    const strength = Math.min(1, impactSpeed / 12);
    this.scaleX = 1 + 0.14 * strength;
    this.scaleY = 1 - 0.14 * strength;
  }

  public triggerDamageReaction(): void {
    this.damageTimer = 0.44;
    this.scaleX = 1.1;
    this.scaleY = 0.92;
  }

  public setSurvivalStatus(status: Partial<AstronautSurvivalVisualStatus>): void {
    if (status.healthRatio !== undefined) {
      this.survivalStatus.healthRatio = THREE.MathUtils.clamp(status.healthRatio, 0, 1);
    }
    if (status.oxygenWarning !== undefined) {
      this.survivalStatus.oxygenWarning = status.oxygenWarning;
    }
    if (status.isDead !== undefined) {
      this.survivalStatus.isDead = status.isDead;
    }
  }

  public sync(
    state: PlayerState,
    dt: number,
    groundBelowY: number,
    externalStatusMat?: THREE.MeshStandardMaterial
  ): void {
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0.016;
    this.elapsed += safeDt;

    // Visual root tracks authoritative physics position & bodyYaw without modifying PlayerState
    this.root.position.set(state.position.x, state.position.y, state.position.z);
    this.bodyAnchor.rotation.y = state.bodyYaw;

    // Grounded contact shadow tracks terrain elevation underneath the astronaut
    const heightAboveGround = Math.max(0, state.position.y - groundBelowY);
    this.contactShadow.position.y = -heightAboveGround + 0.025;
    const shadowScale = Math.max(0.45, 1 - heightAboveGround * 0.18);
    this.contactShadow.scale.setScalar(shadowScale);
    this.shadowMat.opacity =
      0.48 * Math.max(0.25, 1 - heightAboveGround * 0.28);

    // Damped squash-and-stretch back to (1, 1, 1)
    const springFactor = 1 - Math.exp(-14 * safeDt);
    this.scaleX += (1 - this.scaleX) * springFactor;
    this.scaleY += (1 - this.scaleY) * springFactor;
    this.bodyAnchor.scale.set(this.scaleX, this.scaleY, this.scaleX);

    if (this.damageTimer > 0) {
      this.damageTimer = Math.max(0, this.damageTimer - safeDt);
    }

    // Dead collapse tilt vs alive upright stability
    if (this.survivalStatus.isDead) {
      const sl = 1 - Math.exp(-7 * safeDt);
      this.bodyAnchor.rotation.x += (1.18 - this.bodyAnchor.rotation.x) * sl;
    } else {
      // Subtle forward pitch on steep sprints; zero mutation of PlayerState
      const targetLean =
        state.grounded && state.isMoving
          ? -Math.min(0.055, state.horizontalSpeed * 0.006)
          : 0;
      const sl = 1 - Math.exp(-10 * safeDt);
      this.bodyAnchor.rotation.x += (targetLean - this.bodyAnchor.rotation.x) * sl;
    }

    // Subtle vertical look pitch on Neck bone (not keyed by animation clips)
    if (this.neckBone && !this.survivalStatus.isDead) {
      const pitchOffset = THREE.MathUtils.clamp(state.pitch * 0.3, -0.3, 0.3);
      this.neckBone.rotation.x = pitchOffset;
    }

    // Suit status strip color: dead red -> damage flash -> critical O2 pulse -> low O2 amber -> nominal cyan
    this.updateSuitStatusIndicators(externalStatusMat);
  }

  private updateSuitStatusIndicators(externalMat?: THREE.MeshStandardMaterial): void {
    let colorHex = 0x38bdf8;
    let emissiveHex = 0x0ea5e9;
    let intensity = 1.25;

    if (this.survivalStatus.isDead) {
      colorHex = 0xef4444;
      emissiveHex = 0x991b1b;
      intensity = 0.35;
    } else if (this.damageTimer > 0) {
      colorHex = 0xf97316;
      emissiveHex = 0xea580c;
      intensity = 2.1;
    } else if (
      this.survivalStatus.oxygenWarning === 'critical' ||
      this.survivalStatus.oxygenWarning === 'depleted'
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 8.5);
      colorHex = 0xf43f5e;
      emissiveHex = 0xe11d48;
      intensity = 0.65 + pulse * 1.45;
    } else if (this.survivalStatus.oxygenWarning === 'low') {
      colorHex = 0xf59e0b;
      emissiveHex = 0xd97706;
      intensity = 1.15;
    }

    for (let i = 0; i < this.statusMaterials.length; i++) {
      const m = this.statusMaterials[i];
      m.color.setHex(colorHex);
      m.emissive.setHex(emissiveHex);
      m.emissiveIntensity = intensity;
    }
    if (externalMat) {
      externalMat.color.setHex(colorHex);
      externalMat.emissive.setHex(emissiveHex);
      externalMat.emissiveIntensity = intensity;
    }
  }

  private applyVisibility(): void {
    this.bodyAnchor.visible = this.bodyVisible;
    this.contactShadow.visible = this.bodyVisible;
    if (this.loadedScene) {
      this.loadedScene.visible = this.bodyVisible;
    }
    if (this.fallbackGroup) {
      this.fallbackGroup.visible = this.bodyVisible && this.loadedScene === null;
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    this.attachments.clear();
    this.sockets.clear();
    this.statusMaterials.length = 0;
    this.neckBone = null;
    this.loadedScene = null;
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
