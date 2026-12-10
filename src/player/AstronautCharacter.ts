import * as THREE from 'three';
import { PlayerState } from '../engine/types';
import { createContactShadowTexture } from '../world/ProceduralTextures';

/**
 * Composite 11-part procedural astronaut character (bottom-center pivot at y = 0).
 * Supports distance-synced walk/run gait, airborne pose, and jump/land squash-and-stretch.
 */
export class AstronautCharacter {
  public readonly root = new THREE.Group();

  private readonly bodyRig = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly helmetGroup = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly contactShadow: THREE.Mesh;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private gaitPhase = 0;
  private idleTime = 0;
  private scaleX = 1;
  private scaleY = 1;

  constructor(enableShadows: boolean) {
    // Ground contact shadow disc
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(0.55, 20);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.025;
    this.root.add(this.contactShadow);
    this.disposables.push(shadowTex, shadowGeo, shadowMat);

    this.root.add(this.bodyRig);

    // Materials with realistic PBR roughness/metalness separation
    const suitWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf8,
      roughness: 0.68,
      metalness: 0.08,
    });
    const suitJointMat = new THREE.MeshStandardMaterial({
      color: 0x3b475e,
      roughness: 0.78,
      metalness: 0.22,
    });
    const orangeAccentMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.48,
      metalness: 0.16,
    });
    const packAlloyMat = new THREE.MeshStandardMaterial({
      color: 0x8d9bb5,
      roughness: 0.34,
      metalness: 0.72,
    });
    const visorGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.12,
      metalness: 0.94,
    });
    const statusStripMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });

    this.disposables.push(
      suitWhiteMat,
      suitJointMat,
      orangeAccentMat,
      packAlloyMat,
      visorGoldMat,
      statusStripMat
    );

    // 1. Articulated legs (hip pivot at y = 0.68)
    const thighGeo = new THREE.BoxGeometry(0.2, 0.46, 0.22);
    const bootGeo = new THREE.BoxGeometry(0.22, 0.22, 0.3);
    const kneeBandGeo = new THREE.BoxGeometry(0.215, 0.08, 0.235);
    this.disposables.push(thighGeo, bootGeo, kneeBandGeo);

    const buildLeg = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.68, 0);

      const legMesh = new THREE.Mesh(thighGeo, suitWhiteMat);
      legMesh.position.set(0, -0.25, 0);
      legMesh.castShadow = enableShadows;
      legMesh.receiveShadow = true;
      pivot.add(legMesh);

      const knee = new THREE.Mesh(kneeBandGeo, orangeAccentMat);
      knee.position.set(0, -0.26, 0);
      pivot.add(knee);

      const boot = new THREE.Mesh(bootGeo, suitJointMat);
      boot.position.set(0, -0.57, -0.03);
      boot.castShadow = enableShadows;
      boot.receiveShadow = true;
      pivot.add(boot);

      this.bodyRig.add(pivot);
    };

    buildLeg(this.leftLegPivot, -0.14);
    buildLeg(this.rightLegPivot, 0.14);

    // 2. Torso assembly
    this.torsoGroup.position.set(0, 0.72, 0);
    this.bodyRig.add(this.torsoGroup);

    const pelvisGeo = new THREE.BoxGeometry(0.46, 0.16, 0.28);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, suitJointMat);
    pelvisMesh.position.y = 0.04;
    this.torsoGroup.add(pelvisMesh);

    const chestGeo = new THREE.BoxGeometry(0.52, 0.56, 0.32);
    const chestMesh = new THREE.Mesh(chestGeo, suitWhiteMat);
    chestMesh.position.y = 0.36;
    chestMesh.castShadow = enableShadows;
    chestMesh.receiveShadow = true;
    this.torsoGroup.add(chestMesh);

    // Chest control module (facing -Z forward)
    const chestModuleGeo = new THREE.BoxGeometry(0.28, 0.22, 0.08);
    const chestModule = new THREE.Mesh(chestModuleGeo, packAlloyMat);
    chestModule.position.set(0, 0.4, -0.18);
    this.torsoGroup.add(chestModule);

    const chestStripeGeo = new THREE.BoxGeometry(0.535, 0.07, 0.335);
    const chestStripe = new THREE.Mesh(chestStripeGeo, orangeAccentMat);
    chestStripe.position.set(0, 0.16, 0);
    this.torsoGroup.add(chestStripe);

    this.disposables.push(pelvisGeo, chestGeo, chestModuleGeo, chestStripeGeo);

    // 3. PLSS life-support backpack (on +Z back side)
    const packMainGeo = new THREE.BoxGeometry(0.42, 0.52, 0.22);
    const packMain = new THREE.Mesh(packMainGeo, packAlloyMat);
    packMain.position.set(0, 0.4, 0.25);
    packMain.castShadow = enableShadows;
    this.torsoGroup.add(packMain);

    const tankGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.44, 10);
    const tankLeft = new THREE.Mesh(tankGeo, suitWhiteMat);
    tankLeft.position.set(-0.11, 0.4, 0.36);
    const tankRight = new THREE.Mesh(tankGeo, suitWhiteMat);
    tankRight.position.set(0.11, 0.4, 0.36);
    this.torsoGroup.add(tankLeft, tankRight);

    const statusStripGeo = new THREE.BoxGeometry(0.26, 0.045, 0.03);
    const statusStrip = new THREE.Mesh(statusStripGeo, statusStripMat);
    statusStrip.position.set(0, 0.56, 0.37);
    this.torsoGroup.add(statusStrip);

    const antennaGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.42, 6);
    const antenna = new THREE.Mesh(antennaGeo, packAlloyMat);
    antenna.position.set(0.15, 0.84, 0.28);
    this.torsoGroup.add(antenna);

    this.disposables.push(packMainGeo, tankGeo, statusStripGeo, antennaGeo);

    // 4. Articulated arms (shoulder pivot)
    const pauldronGeo = new THREE.BoxGeometry(0.19, 0.16, 0.2);
    const forearmGeo = new THREE.BoxGeometry(0.16, 0.42, 0.17);
    const gauntletGeo = new THREE.BoxGeometry(0.17, 0.14, 0.18);
    this.disposables.push(pauldronGeo, forearmGeo, gauntletGeo);

    const buildArm = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.56, 0);

      const pauldron = new THREE.Mesh(pauldronGeo, orangeAccentMat);
      pauldron.position.set(0, -0.02, 0);
      pivot.add(pauldron);

      const arm = new THREE.Mesh(forearmGeo, suitWhiteMat);
      arm.position.set(0, -0.26, 0);
      arm.castShadow = enableShadows;
      pivot.add(arm);

      const gauntlet = new THREE.Mesh(gauntletGeo, suitJointMat);
      gauntlet.position.set(0, -0.5, 0);
      pivot.add(gauntlet);

      this.torsoGroup.add(pivot);
    };

    buildArm(this.leftArmPivot, -0.35);
    buildArm(this.rightArmPivot, 0.35);

    // 5. Domed EVA helmet + reflective gold visor
    this.helmetGroup.position.set(0, 0.68, 0);
    this.torsoGroup.add(this.helmetGroup);

    const neckRingGeo = new THREE.CylinderGeometry(0.17, 0.19, 0.08, 12);
    const neckRing = new THREE.Mesh(neckRingGeo, suitJointMat);
    neckRing.position.y = 0.02;
    this.helmetGroup.add(neckRing);

    const helmetShellGeo = new THREE.SphereGeometry(0.24, 18, 14);
    const helmetShell = new THREE.Mesh(helmetShellGeo, suitWhiteMat);
    helmetShell.position.y = 0.22;
    helmetShell.scale.set(1.0, 1.04, 1.06);
    helmetShell.castShadow = enableShadows;
    this.helmetGroup.add(helmetShell);

    const visorGeo = new THREE.SphereGeometry(
      0.215,
      16,
      12,
      Math.PI * 0.65,
      Math.PI * 0.7,
      Math.PI * 0.24,
      Math.PI * 0.48
    );
    const visorMesh = new THREE.Mesh(visorGeo, visorGoldMat);
    visorMesh.position.set(0, 0.22, -0.045);
    visorMesh.rotation.y = Math.PI * 0.5;
    this.helmetGroup.add(visorMesh);

    this.disposables.push(neckRingGeo, helmetShellGeo, visorGeo);
  }

  public triggerJumpSquash(): void {
    this.scaleX = 0.88;
    this.scaleY = 1.14;
  }

  public triggerLandSquash(impactSpeed: number): void {
    const strength = Math.min(1, impactSpeed / 12);
    this.scaleX = 1 + 0.18 * strength;
    this.scaleY = 1 - 0.18 * strength;
  }

  public setVisible(visible: boolean): void {
    this.bodyRig.visible = visible;
    this.contactShadow.visible = visible;
  }

  public sync(
    state: PlayerState,
    dt: number,
    distanceMovedXZ: number,
    groundBelowY: number
  ): void {
    this.root.position.set(state.position.x, state.position.y, state.position.z);
    this.bodyRig.rotation.y = state.bodyYaw;

    // Keep contact shadow anchored on terrain surface and fade slightly when airborne
    const heightAboveGround = Math.max(0, state.position.y - groundBelowY);
    this.contactShadow.position.y = -heightAboveGround + 0.025;
    const shadowScale = Math.max(0.45, 1 - heightAboveGround * 0.18);
    this.contactShadow.scale.setScalar(shadowScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity =
      0.48 * Math.max(0.25, 1 - heightAboveGround * 0.28);

    // Smoothly damp squash-and-stretch back to (1, 1, 1)
    const springFactor = 1 - Math.exp(-14 * dt);
    this.scaleX += (1 - this.scaleX) * springFactor;
    this.scaleY += (1 - this.scaleY) * springFactor;
    this.bodyRig.scale.set(this.scaleX, this.scaleY, this.scaleX);

    this.idleTime += dt;

    if (!state.grounded) {
      // Airborne pose
      const airborneBlend = 1 - Math.exp(-10 * dt);
      this.leftLegPivot.rotation.x += (0.35 - this.leftLegPivot.rotation.x) * airborneBlend;
      this.rightLegPivot.rotation.x += (-0.28 - this.rightLegPivot.rotation.x) * airborneBlend;
      this.leftArmPivot.rotation.x += (-0.55 - this.leftArmPivot.rotation.x) * airborneBlend;
      this.rightArmPivot.rotation.x += (-0.55 - this.rightArmPivot.rotation.x) * airborneBlend;
      this.torsoGroup.position.y = 0.72;
      this.torsoGroup.rotation.x += (-0.08 - this.torsoGroup.rotation.x) * airborneBlend;
    } else if (state.isMoving) {
      // Distance-synced gait so feet never skate
      this.gaitPhase += distanceMovedXZ * 3.1;
      const swing = Math.sin(this.gaitPhase) * Math.min(0.75, 0.35 + state.horizontalSpeed * 0.055);
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.78;
      this.rightArmPivot.rotation.x = swing * 0.78;
      this.torsoGroup.position.y = 0.72 + Math.abs(Math.cos(this.gaitPhase)) * 0.035;
      this.torsoGroup.rotation.x = -Math.min(0.14, state.horizontalSpeed * 0.015);
    } else {
      // Relaxed idle breathing
      const relax = 1 - Math.exp(-10 * dt);
      this.leftLegPivot.rotation.x *= 1 - relax;
      this.rightLegPivot.rotation.x *= 1 - relax;
      this.leftArmPivot.rotation.x *= 1 - relax;
      this.rightArmPivot.rotation.x *= 1 - relax;
      this.torsoGroup.position.y = 0.72 + Math.sin(this.idleTime * 2.1) * 0.012;
      this.torsoGroup.rotation.x *= 1 - relax;
    }

    // Subtle helmet pitch tracking
    this.helmetGroup.rotation.x = THREE.MathUtils.clamp(state.pitch * 0.35, -0.35, 0.35);
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
