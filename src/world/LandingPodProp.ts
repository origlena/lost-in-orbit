import * as THREE from 'three';
import {
  createContactShadowTexture,
  createSpacecraftHullTextures,
} from './ProceduralTextures';

export interface StaticBoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Composite multi-part damaged orbital escape capsule landmark seated on the landing plateau.
 * Anchors the survival narrative ("repair a damaged spacecraft") with bottom-center pivot grounding.
 */
export class LandingPodProp {
  public readonly group = new THREE.Group();
  public readonly collider: StaticBoxCollider;

  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly beaconLight: THREE.PointLight;
  private readonly consoleMarker: THREE.Mesh;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private elapsed = 0;

  constructor(worldX: number, groundY: number, worldZ: number, enableShadows: boolean) {
    this.group.position.set(worldX, groundY, worldZ);

    const hullTex = createSpacecraftHullTextures(4);
    this.disposables.push(
      hullTex.albedoMap,
      hullTex.bumpMap,
      hullTex.roughnessMap
    );

    // Materials with deliberate roughness/metalness contrast & procedural seam maps
    const ceramicHullMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      map: hullTex.albedoMap,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.025,
      roughnessMap: hullTex.roughnessMap,
      roughness: 0.56,
      metalness: 0.22,
    });
    const charredShieldMat = new THREE.MeshStandardMaterial({
      color: 0x1e2533,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.34,
    });
    const accentOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.42,
      metalness: 0.22,
    });
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x3b485e,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.32,
      metalness: 0.84,
    });
    const visorGlassMat = new THREE.MeshStandardMaterial({
      color: 0x10223d,
      roughness: 0.1,
      metalness: 0.92,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 0.28,
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.25,
      metalness: 0.2,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.8,
    });

    this.disposables.push(
      ceramicHullMat,
      charredShieldMat,
      accentOrangeMat,
      darkTitaniumMat,
      visorGlassMat,
      this.beaconMat
    );

    // Ground contact shadow disc (flush slightly above terrain to prevent Z-fighting)
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.CircleGeometry(2.8, 28);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    this.group.add(shadowDisc);
    this.disposables.push(shadowTex, shadowGeo, shadowMat);

    // Tilted pod body assembly (hard crash-landing angle)
    const podBody = new THREE.Group();
    podBody.position.set(0, 0.58, 0);
    podBody.rotation.set(-0.07, 0.42, 0.12);
    this.group.add(podBody);

    // 1. Primary conical spacecraft hull (LatheGeometry with smooth 20-segment aerospace profile)
    const hullProfile = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(1.48, 0.08),
      new THREE.Vector2(1.62, 0.45),
      new THREE.Vector2(1.38, 1.55),
      new THREE.Vector2(0.95, 2.45),
      new THREE.Vector2(0.56, 2.82),
      new THREE.Vector2(0.01, 2.86),
    ];
    const hullGeo = new THREE.LatheGeometry(hullProfile, 20);
    const hullMesh = new THREE.Mesh(hullGeo, ceramicHullMat);
    hullMesh.castShadow = enableShadows;
    hullMesh.receiveShadow = true;
    podBody.add(hullMesh);
    this.disposables.push(hullGeo);

    // 2. Charred heat-shield base skirt
    const shieldGeo = new THREE.CylinderGeometry(1.64, 1.46, 0.36, 10);
    const shieldMesh = new THREE.Mesh(shieldGeo, charredShieldMat);
    shieldMesh.position.y = 0.18;
    shieldMesh.castShadow = enableShadows;
    shieldMesh.receiveShadow = true;
    podBody.add(shieldMesh);
    this.disposables.push(shieldGeo);

    // 3. High-visibility orbital orange band
    const stripeGeo = new THREE.CylinderGeometry(1.44, 1.54, 0.28, 10);
    const stripeMesh = new THREE.Mesh(stripeGeo, accentOrangeMat);
    stripeMesh.position.y = 1.02;
    podBody.add(stripeMesh);
    this.disposables.push(stripeGeo);

    // 4. Thruster nozzle bell underneath heat shield
    const nozzleProfile = [
      new THREE.Vector2(0.32, 0),
      new THREE.Vector2(0.46, -0.34),
      new THREE.Vector2(0.56, -0.52),
      new THREE.Vector2(0.42, -0.52),
      new THREE.Vector2(0.28, -0.15),
    ];
    const nozzleGeo = new THREE.LatheGeometry(nozzleProfile, 12);
    const nozzleMesh = new THREE.Mesh(nozzleGeo, darkTitaniumMat);
    nozzleMesh.position.y = 0.04;
    podBody.add(nozzleMesh);
    this.disposables.push(nozzleGeo);

    // 5. Recessed EVA airlock hatch frame + viewport window facing spawn
    const hatchFrameGeo = new THREE.BoxGeometry(0.96, 1.15, 0.22);
    const hatchFrame = new THREE.Mesh(hatchFrameGeo, darkTitaniumMat);
    hatchFrame.position.set(0, 1.25, 1.38);
    hatchFrame.rotation.x = -0.22;
    podBody.add(hatchFrame);
    this.disposables.push(hatchFrameGeo);

    const visorGeo = new THREE.BoxGeometry(0.64, 0.42, 0.26);
    const visorMesh = new THREE.Mesh(visorGeo, visorGlassMat);
    visorMesh.position.set(0, 1.44, 1.41);
    visorMesh.rotation.x = -0.22;
    podBody.add(visorMesh);
    this.disposables.push(visorGeo);

    // 6. Top docking collar & antenna mast
    const collarGeo = new THREE.CylinderGeometry(0.52, 0.62, 0.26, 10);
    const collarMesh = new THREE.Mesh(collarGeo, darkTitaniumMat);
    collarMesh.position.y = 2.94;
    podBody.add(collarMesh);
    this.disposables.push(collarGeo);

    const mastGeo = new THREE.CylinderGeometry(0.035, 0.05, 1.35, 8);
    const mastMesh = new THREE.Mesh(mastGeo, darkTitaniumMat);
    mastMesh.position.set(0.22, 3.62, -0.1);
    mastMesh.rotation.z = -0.18;
    podBody.add(mastMesh);
    this.disposables.push(mastGeo);

    // 7. Distress beacon emitter at top of mast
    const beaconGeo = new THREE.SphereGeometry(0.11, 12, 10);
    const beaconMesh = new THREE.Mesh(beaconGeo, this.beaconMat);
    beaconMesh.position.set(0.34, 4.26, -0.1);
    podBody.add(beaconMesh);
    this.disposables.push(beaconGeo);

    this.beaconLight = new THREE.PointLight(0xf59e0b, 2.4, 12, 2);
    this.beaconLight.position.set(0.34, 4.35, -0.1);
    podBody.add(this.beaconLight);

    // 8. Three deployable landing struts grounded to plateau
    const strutGeo = new THREE.CylinderGeometry(0.075, 0.09, 1.35, 8);
    const padGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.1, 8);
    this.disposables.push(strutGeo, padGeo);

    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3 + 0.5;
      const strut = new THREE.Mesh(strutGeo, darkTitaniumMat);
      strut.position.set(Math.cos(angle) * 1.48, 0.48, Math.sin(angle) * 1.48);
      strut.rotation.z = -Math.cos(angle) * 0.42;
      strut.rotation.x = Math.sin(angle) * 0.42;
      strut.castShadow = enableShadows;
      this.group.add(strut);

      const footPad = new THREE.Mesh(padGeo, charredShieldMat);
      footPad.position.set(Math.cos(angle) * 1.76, 0.05, Math.sin(angle) * 1.76);
      this.group.add(footPad);
    }

    // 9. Compact EVA Fabrication Workstation console mounted beside the airlock hatch
    const terminalBodyGeo = new THREE.BoxGeometry(0.54, 0.72, 0.24);
    const terminalBody = new THREE.Mesh(terminalBodyGeo, darkTitaniumMat);
    terminalBody.position.set(1.22, 0.92, 1.05);
    terminalBody.rotation.y = 0.52;
    this.group.add(terminalBody);

    const terminalScreenGeo = new THREE.PlaneGeometry(0.42, 0.32);
    const terminalScreenMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    const terminalScreen = new THREE.Mesh(terminalScreenGeo, terminalScreenMat);
    terminalScreen.position.set(0, 0.12, 0.125);
    terminalBody.add(terminalScreen);

    // Floating holographic marker above Pod Workstation console to draw player's eye at spawn
    const markerGeo = new THREE.OctahedronGeometry(0.15, 0);
    const markerMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.consoleMarker = new THREE.Mesh(markerGeo, markerMat);
    this.consoleMarker.position.set(1.22, 1.72, 1.05);
    this.group.add(this.consoleMarker);

    // 10. Translucent breathable life-support perimeter ring flush on terrain
    const safeRingGeo = new THREE.RingGeometry(10.28, 10.56, 64);
    const safeRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const safeRingMesh = new THREE.Mesh(safeRingGeo, safeRingMat);
    safeRingMesh.rotation.x = -Math.PI / 2;
    safeRingMesh.position.y = 0.04;
    this.group.add(safeRingMesh);

    this.disposables.push(
      terminalBodyGeo,
      terminalScreenGeo,
      terminalScreenMat,
      markerGeo,
      markerMat,
      safeRingGeo,
      safeRingMat
    );

    // Solid collision bounds around the landing pod (separate from breathable safe zone!)
    this.collider = {
      minX: worldX - 1.65,
      maxX: worldX + 1.65,
      minY: groundY,
      maxY: groundY + 3.4,
      minZ: worldZ - 1.65,
      maxZ: worldZ + 1.65,
    };
  }

  public getWorldPosition(): { x: number; y: number; z: number } {
    return {
      x: this.group.position.x,
      y: this.group.position.y,
      z: this.group.position.z,
    };
  }

  public update(dt: number): void {
    this.elapsed += dt;
    // Slow rhythmic distress beacon pulse in-world
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.8);
    const shaped = pulse * pulse;
    this.beaconMat.emissiveIntensity = 0.95 + shaped * 2.35;
    this.beaconLight.intensity = 1.2 + shaped * 2.8;
    this.consoleMarker.rotation.y = this.elapsed * 1.6;
    this.consoleMarker.position.y = 1.72 + Math.sin(this.elapsed * 2.4) * 0.08;
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
