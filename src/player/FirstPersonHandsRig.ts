import * as THREE from 'three';
import { OxygenWarningLevel } from '../gameplay/survival/OxygenSystem';

/**
 * Lightweight 3D first-person EVA suit forearms, cuffs, and gloved hands attached to
 * the gameplay camera when in First-Person mode. Includes subtle idle breathing sway,
 * walking cadence, and an interaction/mining reach swing.
 */
export class FirstPersonHandsRig {
  public readonly group = new THREE.Group();

  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly disposables: Array<() => void> = [];
  private readonly wristGlowMat: THREE.MeshBasicMaterial;

  private elapsed = 0;
  private walkPhase = 0;
  private swingProgress = 0;
  private scanPulseProgress = 0;
  private oxygenWarning: OxygenWarningLevel = 'none';

  constructor() {
    const suitWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xdbe4f0,
      roughness: 0.52,
      metalness: 0.16,
    });
    const cuffAmberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.38,
      metalness: 0.48,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.22,
    });
    const wristGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
    });
    this.wristGlowMat = wristGlowMat;

    const forearmGeo = new THREE.BoxGeometry(0.105, 0.1, 0.34);
    const cuffGeo = new THREE.BoxGeometry(0.118, 0.112, 0.055);
    const gloveGeo = new THREE.BoxGeometry(0.095, 0.088, 0.14);
    const displayGeo = new THREE.PlaneGeometry(0.068, 0.042);

    this.disposables.push(() => {
      suitWhiteMat.dispose();
      cuffAmberMat.dispose();
      gloveMat.dispose();
      wristGlowMat.dispose();
      forearmGeo.dispose();
      cuffGeo.dispose();
      gloveGeo.dispose();
      displayGeo.dispose();
    });

    const buildArm = (isLeft: boolean): THREE.Group => {
      const arm = new THREE.Group();
      const forearm = new THREE.Mesh(forearmGeo, suitWhiteMat);
      forearm.position.set(0, 0, 0.14);
      arm.add(forearm);

      const cuff = new THREE.Mesh(cuffGeo, cuffAmberMat);
      cuff.position.set(0, 0, -0.02);
      arm.add(cuff);

      const glove = new THREE.Mesh(gloveGeo, gloveMat);
      glove.position.set(0, -0.005, -0.11);
      arm.add(glove);

      if (isLeft) {
        // Subtle illuminated wrist telemetry strip on left EVA cuff
        const wristDisplay = new THREE.Mesh(displayGeo, wristGlowMat);
        wristDisplay.position.set(0.008, 0.058, 0.04);
        wristDisplay.rotation.x = -Math.PI / 2;
        arm.add(wristDisplay);
      }

      return arm;
    };

    const leftMesh = buildArm(true);
    this.leftArm.add(leftMesh);
    this.leftArm.position.set(-0.34, -0.29, -0.44);
    this.leftArm.rotation.set(0.16, 0.24, -0.12);

    const rightMesh = buildArm(false);
    this.rightArm.add(rightMesh);
    this.rightArm.position.set(0.35, -0.28, -0.44);
    this.rightArm.rotation.set(0.14, -0.22, 0.1);

    this.group.add(this.leftArm, this.rightArm);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public triggerActionSwing(): void {
    this.swingProgress = 1;
  }

  public triggerScanPulse(): void {
    this.scanPulseProgress = 1;
  }

  public setOxygenWarningState(warning: OxygenWarningLevel): void {
    this.oxygenWarning = warning;
  }

  public update(dt: number, horizontalSpeed: number, grounded: boolean): void {
    this.elapsed += dt;
    const speedNorm = grounded ? Math.min(1, horizontalSpeed / 5.5) : 0;
    if (speedNorm > 0.05) {
      this.walkPhase += dt * (6.2 + horizontalSpeed * 0.9);
    }

    if (this.swingProgress > 0) {
      this.swingProgress = Math.max(0, this.swingProgress - dt * 3.8);
    }
    if (this.scanPulseProgress > 0) {
      this.scanPulseProgress = Math.max(0, this.scanPulseProgress - dt * 2.2);
      this.wristGlowMat.color.setHex(this.scanPulseProgress > 0.5 ? 0x34d399 : 0x7dd3fc);
    } else if (this.oxygenWarning === 'critical' || this.oxygenWarning === 'depleted') {
      const pulse = Math.sin(this.elapsed * 8.5) > 0;
      this.wristGlowMat.color.setHex(pulse ? 0xf43f5e : 0xfb7185);
    } else if (this.oxygenWarning === 'low') {
      this.wristGlowMat.color.setHex(0xf59e0b);
    } else {
      this.wristGlowMat.color.setHex(0x38bdf8);
    }
    const swingEase = Math.sin(this.swingProgress * Math.PI);
    const scanRaise = Math.sin(this.scanPulseProgress * Math.PI);

    const idleBreath = Math.sin(this.elapsed * 1.55) * 0.006;
    const bobX = Math.cos(this.walkPhase) * 0.016 * speedNorm;
    const bobY = Math.abs(Math.sin(this.walkPhase)) * 0.014 * speedNorm;

    this.leftArm.position.set(
      -0.34 + bobX + scanRaise * 0.09,
      -0.295 - bobY + idleBreath + scanRaise * 0.08,
      -0.44 - scanRaise * 0.06
    );
    this.leftArm.rotation.set(0.16 + scanRaise * 0.2, 0.24 + scanRaise * 0.25, -0.12);

    this.rightArm.position.set(
      0.35 - bobX - swingEase * 0.06,
      -0.285 - bobY + idleBreath + swingEase * 0.045,
      -0.44 - swingEase * 0.14
    );
    this.rightArm.rotation.set(
      0.14 - swingEase * 0.38,
      -0.22 + swingEase * 0.22,
      0.1
    );
  }

  public dispose(): void {
    for (const fn of this.disposables) {
      fn();
    }
  }
}
