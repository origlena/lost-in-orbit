import * as THREE from 'three';
import {
  SHAFT_BOUNDS,
  SerializedUndergroundState,
  SUBGLACIAL_FLOOR_Y,
  SUBGLACIAL_SURFACE_Y,
} from '../gameplay/underground/UndergroundTypes';
import { UNSTABLE_ICE_HAZARD_ZONES } from '../gameplay/underground/UndergroundSystem';

function createUndergroundSignTexture(
  title: string,
  subtitle: string,
  accent: string
): THREE.Texture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([7, 17, 32, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#071120';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = accent;
    ctx.fillRect(16, 18, 8, 92);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 24px monospace';
    ctx.fillText(title, 36, 56, 456);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 17px monospace';
    ctx.fillText(subtitle, 36, 92, 456);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Multi-part 3D subterranean research complex & drill shaft for Chapter 3 ("Beneath the Ice").
 * All walls, doorways, elevator platform, catwalk, hazard zones, crystal nodes, harmonic
 * signal receiver, and archive core pedestal align 1-to-1 with UndergroundSystem colliders.
 */
export class SubglacialComplexProp {
  public readonly group = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  // Moving drill hoist elevator group
  private readonly elevatorGroup = new THREE.Group();
  private readonly elevatorLedMat: THREE.MeshStandardMaterial;

  // Animated security door panels
  private readonly complexDoorPanel: THREE.Mesh;
  private readonly observationDoorPanel: THREE.Mesh;
  private readonly deepDoorPanel: THREE.Mesh;
  private readonly archiveDoorPanel: THREE.Mesh;

  private complexOpenTarget = 0;
  private complexOpenCurrent = 0;
  private observationOpenTarget = 0;
  private observationOpenCurrent = 0;
  private deepOpenTarget = 0;
  private deepOpenCurrent = 0;
  private archiveOpenTarget = 0;
  private archiveOpenCurrent = 0;

  // Dynamic lighting & materials
  private readonly labCeilingMat: THREE.MeshStandardMaterial;
  private readonly hazardCrackMat: THREE.MeshStandardMaterial;
  private readonly complexAccessLedMat: THREE.MeshStandardMaterial;
  private readonly labPowerLedMat: THREE.MeshStandardMaterial;
  private readonly archivePowerLedMat: THREE.MeshStandardMaterial;

  // Crystal veins (hidden once harvested)
  private readonly crystalNode1Group = new THREE.Group();
  private readonly crystalNode2Group = new THREE.Group();

  // Deep-Ice Signal Receiver rings & Lost Navigation Core orb
  private readonly receiverPivot = new THREE.Group();
  private readonly receiverGlowMat: THREE.MeshStandardMaterial;
  private readonly archiveCoreGroup = new THREE.Group();
  private readonly navComponentSlotMesh: THREE.Mesh;

  // Lightweight underground lights (<= 4 unshadowed PointLights)
  private readonly galleryLight: THREE.PointLight;
  private readonly complexLight: THREE.PointLight;
  private readonly deepChamberLight: THREE.PointLight;

  // Sub-glacial floating frost/condensation particles
  private readonly frostPoints: THREE.Points;
  private readonly frostPositions: Float32Array;

  private elapsed = 0;
  private labPowerOn = false;
  private receiverRepaired = false;
  private freqAnalyzed = false;

  constructor(enableShadows: boolean) {
    const fy = SUBGLACIAL_FLOOR_Y;

    const rockFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x162234,
        roughness: 0.85,
        metalness: 0.25,
      })
    );
    const alloyWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2c3b50,
        roughness: 0.65,
        metalness: 0.45,
      })
    );
    const darkSteelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a2433,
        roughness: 0.55,
        metalness: 0.72,
      })
    );
    const iceWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5ea5d4,
        emissive: new THREE.Color(0x0c3454),
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.12,
        transparent: true,
        opacity: 0.82,
      })
    );
    const doorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.42,
        metalness: 0.78,
      })
    );
    const catwalkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.48,
        metalness: 0.68,
      })
    );
    const cautionAmberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: new THREE.Color(0xb45309),
        emissiveIntensity: 0.45,
        roughness: 0.4,
      })
    );
    const cyanCrystalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: 1.35,
        roughness: 0.18,
      })
    );

    this.hazardCrackMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xf97316),
        emissiveIntensity: 1.25,
        roughness: 0.3,
      })
    );
    this.labCeilingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0x991b1b),
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    this.elevatorLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x0ea5e9),
        emissiveIntensity: 1.8,
      })
    );
    this.complexAccessLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: new THREE.Color(0xd97706),
        emissiveIntensity: 1.7,
      })
    );
    this.labPowerLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 1.7,
      })
    );
    this.archivePowerLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 1.7,
      })
    );
    this.receiverGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xb91c1c),
        emissiveIntensity: 1.4,
      })
    );

    // =========================================================================
    // 1. CONTINUOUS SUBTERRANEAN FLOOR, DRILL SHAFT LINER & ELEVATOR
    // =========================================================================
    this.addBox(34.5, 0.4, 83.0, 12.75, fy - 0.2, -125.5, rockFloorMat);

    // 25m vertical Drill Shaft Liner (x ∈ [8,11], z ∈ [-88,-85], Y ∈ [-18, +7])
    const shaftHeight = SUBGLACIAL_SURFACE_Y - fy;
    const shaftMidY = (SUBGLACIAL_SURFACE_Y + fy) * 0.5;
    this.addBox(0.5, shaftHeight, 4.0, 7.75, shaftMidY, -86.5, darkSteelMat);
    this.addBox(0.5, shaftHeight, 4.0, 11.25, shaftMidY, -86.5, darkSteelMat);
    this.addBox(4.0, shaftHeight, 0.5, 9.5, shaftMidY, -84.75, darkSteelMat);
    this.addBox(4.0, shaftHeight - 4.2, 0.5, 9.5, shaftMidY + 2.1, -88.25, darkSteelMat);

    // Shaft horizontal structural rings every 3.5m for vertical depth sensation during ride!
    for (let ry = fy + 4.4; ry < SUBGLACIAL_SURFACE_Y - 0.8; ry += 3.5) {
      this.addBox(3.4, 0.16, 0.16, 9.5, ry, -85.08, cautionAmberMat);
      this.addBox(3.4, 0.16, 0.16, 9.5, ry, -87.92, cautionAmberMat);
      this.addBox(0.16, 0.16, 3.0, 8.08, ry, -86.5, this.elevatorLedMat);
      this.addBox(0.16, 0.16, 3.0, 10.92, ry, -86.5, this.elevatorLedMat);
    }

    // Moving Elevator Car Platform (initial height SUBGLACIAL_SURFACE_Y)
    this.elevatorGroup.position.set(0, SUBGLACIAL_SURFACE_Y, 0);
    this.group.add(this.elevatorGroup);

    const deckMesh = this.createBox(3.0, 0.44, 3.0, 9.5, -0.22, -86.5, catwalkMat, enableShadows);
    this.elevatorGroup.add(deckMesh);
    this.elevatorGroup.add(this.createBox(2.9, 0.06, 0.14, 9.5, 0.02, -85.15, cautionAmberMat));
    this.elevatorGroup.add(this.createBox(2.9, 0.06, 0.14, 9.5, 0.02, -87.85, cautionAmberMat));
    // Elevator corner gantry posts & top bar
    for (const [px, pz] of [
      [8.15, -85.15],
      [10.85, -85.15],
      [8.15, -87.85],
      [10.85, -87.85],
    ]) {
      this.elevatorGroup.add(this.createBox(0.14, 2.5, 0.14, px, 1.25, pz, darkSteelMat));
    }
    this.elevatorGroup.add(this.createBox(2.9, 0.14, 0.16, 9.5, 2.5, -86.5, darkSteelMat));
    // Onboard Elevator Control Pedestal (8.65, y+1.15, -86.5)
    this.elevatorGroup.add(this.createBox(0.45, 1.15, 0.55, 8.45, 0.58, -86.5, darkSteelMat));
    this.elevatorGroup.add(this.createBox(0.12, 0.25, 0.35, 8.69, 0.95, -86.5, this.elevatorLedMat));

    // Top Shaft Call Console (11.75, +7.0, -84.25) & Bottom Call Console (11.75, -18.0, -88.8)
    this.addBox(0.55, 1.3, 0.55, 11.75, SUBGLACIAL_SURFACE_Y + 0.65, -84.25, darkSteelMat);
    this.addBox(0.32, 0.26, 0.12, 11.75, SUBGLACIAL_SURFACE_Y + 1.05, -83.95, this.elevatorLedMat);

    this.addBox(0.55, 1.3, 0.55, 11.75, fy + 0.65, -88.8, darkSteelMat);
    this.addBox(0.32, 0.26, 0.12, 11.75, fy + 1.05, -89.1, this.elevatorLedMat);

    // =========================================================================
    // 2. DRILL GALLERY, MACHINERY, ICE HAZARDS & SAFE CATWALK
    // =========================================================================
    this.addBox(0.6, 4.8, 31.6, 5.2, fy + 2.4, -100.2, alloyWallMat);
    this.addBox(0.6, 4.8, 31.6, 13.8, fy + 2.4, -100.2, alloyWallMat);
    this.addBox(8.0, 4.8, 0.6, 9.5, fy + 2.4, -84.7, alloyWallMat);
    this.addBox(2.5, 4.8, 0.5, 6.75, fy + 2.4, -88.1, alloyWallMat);
    this.addBox(2.5, 4.8, 0.5, 12.25, fy + 2.4, -88.1, alloyWallMat);
    this.addBox(9.2, 0.6, 28.0, 9.5, fy + 5.1, -102.0, darkSteelMat);

    // Translucent glacial ice formations flanking the drill gallery walls
    for (const [ix, iz, w, ih, d] of [
      [5.85, -93.0, 0.7, 3.2, 4.2],
      [5.85, -101.0, 0.75, 3.8, 5.2],
      [5.85, -109.5, 0.7, 3.1, 4.4],
      [13.25, -95.0, 0.45, 2.8, 3.5],
      [13.25, -106.0, 0.45, 3.4, 4.5],
    ]) {
      this.addBox(w, ih, d, ix, fy + ih * 0.5, iz, iceWallMat);
    }

    // Abandoned Industrial Drill Rig Machinery on SW landing (6.6, -18, -90.5)
    this.addBox(1.5, 2.2, 1.8, 6.6, fy + 1.1, -90.5, darkSteelMat);
    const drillCyl = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.45, 0.25, 2.4, 10)),
      cautionAmberMat
    );
    drillCyl.position.set(6.6, fy + 2.6, -90.5);
    this.group.add(drillCyl);

    // 3 Glowing Unstable Ice Hazard Plates (x ∈ [5.9, 9.7])
    for (const z of UNSTABLE_ICE_HAZARD_ZONES) {
      const b = z.bounds;
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      this.addBox(w, 0.06, d, cx, fy + 0.03, cz, iceWallMat);
      this.addBox(w * 0.84, 0.08, 0.14, cx, fy + 0.05, cz - 0.6, this.hazardCrackMat);
      this.addBox(w * 0.76, 0.08, 0.14, cx + 0.2, fy + 0.05, cz + 0.6, this.hazardCrackMat);
      this.addBox(0.14, 0.08, d * 0.8, cx - 0.3, fy + 0.05, cz, this.hazardCrackMat);
    }

    // 100% Safe Reinforced Catwalk Path along East side (x ∈ [10.4, 13.1], z ∈ [-112, -92])
    this.addBox(2.7, 0.08, 20.0, 11.75, fy + 0.04, -102.0, catwalkMat);
    this.addBox(0.12, 0.09, 20.0, 10.48, fy + 0.05, -102.0, cautionAmberMat);
    this.addBox(0.12, 0.09, 20.0, 13.02, fy + 0.05, -102.0, cautionAmberMat);
    for (let pz = -111; pz <= -93; pz += 3) {
      this.addBox(0.1, 0.9, 0.1, 10.48, fy + 0.45, pz, cautionAmberMat);
    }

    // Gallery north bulkhead + Complex Access Terminal (11.8, -18, -114.6)
    this.addBox(2.5, 4.8, 0.5, 6.75, fy + 2.4, -116.0, alloyWallMat);
    this.addBox(2.5, 4.8, 0.5, 12.25, fy + 2.4, -116.0, alloyWallMat);
    this.addBox(3.4, 1.0, 0.5, 9.5, fy + 4.3, -116.0, darkSteelMat);

    this.complexDoorPanel = this.createBox(3.0, 3.8, 0.26, 9.5, fy + 1.9, -116.0, doorMat);
    this.group.add(this.complexDoorPanel);

    this.addBox(0.6, 1.3, 0.6, 11.8, fy + 0.65, -114.6, darkSteelMat);
    this.addBox(0.36, 0.28, 0.14, 11.8, fy + 1.05, -114.28, this.complexAccessLedMat);

    // =========================================================================
    // 3. CENTRAL CORRIDOR & 4 LAB WINGS
    // =========================================================================
    // Corridor West divider (gaps: [-124..-120.4], [-136..-132.4])
    this.addBox(0.6, 4.8, 4.4, 6.2, fy + 2.4, -118.2, alloyWallMat);
    this.addBox(0.6, 4.8, 8.4, 6.2, fy + 2.4, -128.2, alloyWallMat);
    this.addBox(0.6, 4.8, 6.0, 6.2, fy + 2.4, -139.0, alloyWallMat);
    // Corridor East divider
    this.addBox(0.6, 4.8, 4.4, 12.8, fy + 2.4, -118.2, alloyWallMat);
    this.addBox(0.6, 4.8, 8.4, 12.8, fy + 2.4, -128.2, alloyWallMat);
    this.addBox(0.6, 4.8, 6.0, 12.8, fy + 2.4, -139.0, alloyWallMat);

    // Outer walls for all 4 Lab Wings
    this.addBox(0.6, 4.8, 10.0, -3.8, fy + 2.4, -122.0, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 1.2, fy + 2.4, -117.2, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 1.2, fy + 2.4, -126.8, alloyWallMat);

    this.addBox(0.6, 4.8, 14.0, -3.8, fy + 2.4, -134.5, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 1.2, fy + 2.4, -128.3, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 1.2, fy + 2.4, -141.3, alloyWallMat);

    this.addBox(0.6, 4.8, 10.0, 22.8, fy + 2.4, -122.0, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 17.8, fy + 2.4, -117.2, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 17.8, fy + 2.4, -126.8, alloyWallMat);

    this.addBox(0.6, 4.8, 14.0, 22.8, fy + 2.4, -134.5, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 17.8, fy + 2.4, -128.3, alloyWallMat);
    this.addBox(10.6, 4.8, 0.6, 17.8, fy + 2.4, -141.3, alloyWallMat);

    // Corridor & Labs Roof
    this.addBox(27.4, 0.7, 26.2, 9.5, fy + 5.15, -129.1, darkSteelMat);

    // Lab Power Breaker Terminal (SW Room: -1.6, -18, -122.0)
    this.addBox(1.4, 2.1, 2.2, -2.5, fy + 1.05, -122.0, darkSteelMat);
    this.addBox(0.55, 1.3, 0.7, -1.6, fy + 0.65, -122.0, alloyWallMat);
    this.addBox(0.14, 0.4, 0.45, -1.32, fy + 1.05, -122.0, this.labPowerLedMat);

    // Cryogenic Terminal 01 (NW Room: -1.6, -18, -134.5) & Cryo Pods
    this.addBox(0.8, 1.25, 1.4, -1.6, fy + 0.62, -134.5, darkSteelMat);
    this.addBox(0.14, 0.55, 1.1, -1.4, fy + 1.45, -134.5, cyanCrystalMat);
    for (const cz of [-130.5, -137.5]) {
      this.addBox(1.1, 2.3, 1.1, 2.2, fy + 1.15, cz, iceWallMat);
    }

    // Crystal Vein 1 in NW Cryo Storage (-1.2, -18, -139.2)
    this.crystalNode1Group.position.set(-1.2, fy, -139.2);
    this.populateCrystalCluster(this.crystalNode1Group, cyanCrystalMat);
    this.group.add(this.crystalNode1Group);

    // Geological Terminal 02 (SE Room: 20.6, -18, -122.0)
    this.addBox(0.8, 1.25, 1.4, 20.6, fy + 0.62, -122.0, darkSteelMat);
    this.addBox(0.14, 0.55, 1.1, 20.4, fy + 1.45, -122.0, cyanCrystalMat);

    // Observation Chamber Security Door (NE Doorway x=12.5, z=-134.2)
    this.observationDoorPanel = this.createBox(0.26, 3.8, 3.6, 12.5, fy + 1.9, -134.2, doorMat);
    this.group.add(this.observationDoorPanel);

    // Observation Terminal 03 (18.8, -18, -131.8) & Navigation Locker (20.6, -18, -137.2)
    this.addBox(1.2, 1.2, 0.8, 18.8, fy + 0.6, -131.8, darkSteelMat);
    this.addBox(0.95, 0.5, 0.14, 18.8, fy + 1.4, -131.5, cyanCrystalMat);

    this.addBox(1.1, 2.2, 1.1, 20.6, fy + 1.1, -137.2, darkSteelMat);
    this.addBox(0.85, 0.35, 0.16, 20.6, fy + 1.4, -136.6, cautionAmberMat);

    // Switchable lab ceiling strips
    for (const [lx, lz] of [
      [9.5, -120.0],
      [9.5, -129.0],
      [9.5, -137.5],
      [1.2, -122.0],
      [1.2, -134.5],
      [17.8, -122.0],
      [17.8, -134.5],
    ]) {
      this.addBox(1.6, 0.12, 0.45, lx, fy + 4.72, lz, this.labCeilingMat);
    }

    // =========================================================================
    // 4. DEEP ICE MONITORING CHAMBER & SIGNAL RECEIVER (Z ∈ [-166, -142])
    // =========================================================================
    // Sector-C North Vault Wall (z = -142.0, doorway [8, 11])
    this.addBox(5.6, 7.8, 0.6, 5.2, fy + 3.9, -142.0, alloyWallMat);
    this.addBox(5.6, 7.8, 0.6, 13.8, fy + 3.9, -142.0, alloyWallMat);
    this.addBox(3.4, 3.6, 0.6, 9.5, fy + 6.0, -142.0, darkSteelMat);
    this.deepDoorPanel = this.createBox(3.0, 4.2, 0.28, 9.5, fy + 2.1, -142.0, doorMat);
    this.group.add(this.deepDoorPanel);

    // Vaulted Deep Ice Monitoring Walls & Roof (height 7.8m)
    this.addBox(0.6, 7.8, 24.6, 2.7, fy + 3.9, -154.0, iceWallMat);
    this.addBox(14.0, 7.8, 0.6, 9.5, fy + 3.9, -166.3, iceWallMat);
    this.addBox(0.6, 7.8, 13.8, 16.3, fy + 3.9, -148.6, alloyWallMat);
    this.addBox(0.6, 7.8, 7.0, 16.3, fy + 3.9, -163.0, alloyWallMat);
    this.addBox(0.6, 3.6, 4.4, 16.3, fy + 6.0, -157.5, darkSteelMat);

    // Vault ceiling spanning Deep Monitoring & Archive Vault
    this.addBox(27.6, 0.8, 25.0, 16.0, fy + 8.2, -154.2, darkSteelMat);

    // Glacial spires around vaulted Deep Ice Monitoring Chamber corners
    for (const [sx, sz, h] of [
      [3.8, -145.5, 5.5],
      [3.9, -163.5, 6.2],
      [14.8, -163.8, 5.8],
      [14.8, -145.5, 5.0],
    ]) {
      const spire = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.95, h, 5)),
        iceWallMat
      );
      spire.position.set(sx, fy + h * 0.5, sz);
      this.group.add(spire);
    }

    // Crystal Vein 2 in Deep Ice Chamber (4.6, -18, -149.5)
    this.crystalNode2Group.position.set(4.6, fy, -149.5);
    this.populateCrystalCluster(this.crystalNode2Group, cyanCrystalMat);
    this.group.add(this.crystalNode2Group);

    // Deep-Ice Signal Receiver (9.5, -18, -157.5)
    const recBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.3, 1.5, 0.8, 10)),
      darkSteelMat
    );
    recBase.position.set(9.5, fy + 0.4, -157.5);
    this.group.add(recBase);

    this.receiverPivot.position.set(9.5, fy + 2.2, -157.5);
    this.group.add(this.receiverPivot);

    const ringGeo = this.trackGeo(new THREE.TorusGeometry(1.15, 0.08, 8, 28));
    const ringA = new THREE.Mesh(ringGeo, this.receiverGlowMat);
    const ringB = new THREE.Mesh(ringGeo, cyanCrystalMat);
    ringB.rotation.y = Math.PI / 2;
    this.receiverPivot.add(ringA, ringB);

    // Frequency Console (6.2, -18, -157.5)
    this.addBox(1.3, 1.15, 0.9, 6.2, fy + 0.58, -157.5, darkSteelMat);
    this.addBox(1.0, 0.55, 0.14, 6.2, fy + 1.38, -157.15, this.receiverGlowMat);

    // =========================================================================
    // 5. NAVIGATION ARCHIVE VAULT (X ∈ [16.6, 29], Z ∈ [-164, -150])
    // =========================================================================
    this.archiveDoorPanel = this.createBox(0.28, 4.2, 4.0, 16.3, fy + 2.1, -157.5, doorMat);
    this.group.add(this.archiveDoorPanel);

    this.addBox(0.6, 7.8, 15.0, 29.3, fy + 3.9, -157.0, alloyWallMat);
    this.addBox(13.6, 7.8, 0.6, 22.8, fy + 3.9, -149.7, alloyWallMat);
    this.addBox(13.6, 7.8, 0.6, 22.8, fy + 3.9, -164.3, alloyWallMat);

    // Archive Power Relay (20.8, -18, -161.8)
    this.addBox(1.3, 1.6, 0.7, 20.8, fy + 0.8, -161.8, darkSteelMat);
    this.addBox(0.45, 0.35, 0.14, 20.8, fy + 1.25, -161.4, this.archivePowerLedMat);

    // Astrogation Core Pedestal (26.2, -18, -157.0)
    const ped = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.05, 1.3, 1.0, 8)),
      darkSteelMat
    );
    ped.position.set(26.2, fy + 0.5, -157.0);
    this.group.add(ped);

    this.navComponentSlotMesh = this.createBox(
      0.42,
      0.22,
      0.42,
      25.1,
      fy + 1.0,
      -157.0,
      cautionAmberMat
    );
    this.navComponentSlotMesh.visible = false;
    this.group.add(this.navComponentSlotMesh);

    this.archiveCoreGroup.position.set(26.2, fy + 1.95, -157.0);
    const coreGem = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.48, 0)),
      cautionAmberMat
    );
    const coreRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.75, 0.06, 8, 24)),
      cyanCrystalMat
    );
    coreRing.rotation.x = Math.PI / 2;
    this.archiveCoreGroup.add(coreGem, coreRing);
    this.group.add(this.archiveCoreGroup);

    // Entrance & Archive Signage
    const signTex = this.trackTex(
      createUndergroundSignTexture(
        'HELIOS-FOUR // SUB-GLACIAL LEVEL',
        'DEPTH -18.0M · FOLLOW REINFORCED CATWALK',
        '#38bdf8'
      )
    );
    const signMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(3.8, 0.9)),
      this.trackMat(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    signMesh.position.set(9.5, fy + 4.05, -88.4);
    signMesh.rotation.y = Math.PI;
    this.group.add(signMesh);

    // =========================================================================
    // 6. SUB-GLACIAL LIGHTS & CONDENSATION FROST PARTICLES
    // =========================================================================
    this.galleryLight = new THREE.PointLight(0x38bdf8, 6.0, 32, 1.3);
    this.galleryLight.position.set(10.5, fy + 4.1, -101.0);
    this.group.add(this.galleryLight);

    this.complexLight = new THREE.PointLight(0xef4444, 4.5, 34, 1.3);
    this.complexLight.position.set(9.5, fy + 4.1, -129.0);
    this.group.add(this.complexLight);

    this.deepChamberLight = new THREE.PointLight(0x38bdf8, 6.5, 34, 1.3);
    this.deepChamberLight.position.set(11.5, fy + 6.4, -156.5);
    this.group.add(this.deepChamberLight);

    const frostCount = 96;
    this.frostPositions = new Float32Array(frostCount * 3);
    for (let i = 0; i < frostCount; i++) {
      this.frostPositions[i * 3] = -2 + Math.random() * 29;
      this.frostPositions[i * 3 + 1] = fy + 0.4 + Math.random() * 5.2;
      this.frostPositions[i * 3 + 2] = -165 + Math.random() * 78;
    }
    const frostGeo = this.trackGeo(new THREE.BufferGeometry());
    frostGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.frostPositions, 3)
    );
    this.frostPoints = new THREE.Points(
      frostGeo,
      this.trackMat(
        new THREE.PointsMaterial({
          color: 0xbaf3ff,
          size: 0.14,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      )
    );
    this.group.add(this.frostPoints);
  }

  public applyState(state: SerializedUndergroundState): void {
    this.elevatorGroup.position.y = state.elevatorY;

    this.complexOpenTarget = state.complexAccessActivated ? 1 : 0;
    this.observationOpenTarget = state.labPowerRestored ? 1 : 0;
    this.deepOpenTarget =
      state.labPowerRestored &&
      state.archivedLogIds.length >= 3 &&
      state.navComponentRecovered
        ? 1
        : 0;
    this.archiveOpenTarget = state.frequencyAnalyzed ? 1 : 0;

    this.labPowerOn = state.labPowerRestored;
    this.receiverRepaired = state.signalReceiverRepaired;
    this.freqAnalyzed = state.frequencyAnalyzed;

    if (this.labPowerOn) {
      this.labCeilingMat.color.setHex(0xe0f2fe);
      this.labCeilingMat.emissive.setHex(0xbae6fd);
      this.labCeilingMat.emissiveIntensity = 1.65;
      this.complexLight.color.setHex(0xdbeafe);
      this.complexLight.intensity = 8.5;
      this.labPowerLedMat.color.setHex(0x34d399);
      this.labPowerLedMat.emissive.setHex(0x10b981);
    } else {
      this.labCeilingMat.color.setHex(0xef4444);
      this.labCeilingMat.emissive.setHex(0x7f1d1d);
      this.labCeilingMat.emissiveIntensity = 0.85;
      this.complexLight.color.setHex(0xef4444);
      this.complexLight.intensity = 4.2;
      this.labPowerLedMat.color.setHex(0xef4444);
      this.labPowerLedMat.emissive.setHex(0xef4444);
    }

    if (state.complexAccessActivated) {
      this.complexAccessLedMat.color.setHex(0x34d399);
      this.complexAccessLedMat.emissive.setHex(0x10b981);
    }

    if (state.archivePowerRestored) {
      this.archivePowerLedMat.color.setHex(0x34d399);
      this.archivePowerLedMat.emissive.setHex(0x10b981);
    }

    if (this.receiverRepaired) {
      this.receiverGlowMat.color.setHex(0x22d3ee);
      this.receiverGlowMat.emissive.setHex(0x06b6d4);
      this.receiverGlowMat.emissiveIntensity = 1.9;
    } else {
      this.receiverGlowMat.color.setHex(0xef4444);
      this.receiverGlowMat.emissive.setHex(0xb91c1c);
    }

    this.crystalNode1Group.visible = !state.harvestedCrystalNodeIds.includes(
      'underground_crystal_node_1'
    );
    this.crystalNode2Group.visible = !state.harvestedCrystalNodeIds.includes(
      'underground_crystal_node_2'
    );
    this.navComponentSlotMesh.visible = state.navComponentInserted;
    this.archiveCoreGroup.visible = !state.lostNavCoreRecovered;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    const smooth = Math.min(1, dt * 6.0);

    this.complexOpenCurrent +=
      (this.complexOpenTarget - this.complexOpenCurrent) * smooth;
    this.complexDoorPanel.position.x = 9.5 + this.complexOpenCurrent * 2.8;

    this.observationOpenCurrent +=
      (this.observationOpenTarget - this.observationOpenCurrent) * smooth;
    this.observationDoorPanel.position.z =
      -134.2 - this.observationOpenCurrent * 3.4;

    this.deepOpenCurrent += (this.deepOpenTarget - this.deepOpenCurrent) * smooth;
    this.deepDoorPanel.position.x = 9.5 + this.deepOpenCurrent * 2.8;

    this.archiveOpenCurrent +=
      (this.archiveOpenTarget - this.archiveOpenCurrent) * smooth;
    this.archiveDoorPanel.position.z = -157.5 - this.archiveOpenCurrent * 3.8;

    // Pulse ice fracture hazard seams clearly so players recognize danger zones
    this.hazardCrackMat.emissiveIntensity =
      0.95 + 0.65 * Math.sin(this.elapsed * 4.4);

    // Signal receiver ring spin
    if (this.receiverRepaired) {
      this.receiverPivot.rotation.x = 0.08 * Math.sin(this.elapsed * 0.8);
      this.receiverPivot.rotation.y +=
        dt * (this.freqAnalyzed ? 1.55 : 0.7);
      this.receiverPivot.rotation.z = 0;
    } else {
      this.receiverPivot.rotation.set(0.45, 0.25, -0.35);
    }

    if (this.archiveCoreGroup.visible) {
      this.archiveCoreGroup.rotation.y += dt * 1.1;
      this.archiveCoreGroup.position.y =
        SUBGLACIAL_FLOOR_Y + 1.95 + Math.sin(this.elapsed * 2.2) * 0.14;
    }

    // Subtle floating condensation particles
    const attr = this.frostPoints.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    for (let i = 0; i < this.frostPositions.length; i += 3) {
      this.frostPositions[i + 1] += dt * 0.18;
      if (this.frostPositions[i + 1] > SUBGLACIAL_FLOOR_Y + 6.2) {
        this.frostPositions[i + 1] = SUBGLACIAL_FLOOR_Y + 0.3;
      }
    }
    attr.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }

  private populateCrystalCluster(
    target: THREE.Group,
    mat: THREE.Material
  ): void {
    const offsets: Array<[number, number, number, number, number]> = [
      [0, 0.65, 0, 0.24, 1.3],
      [0.32, 0.45, 0.18, 0.16, 0.9],
      [-0.28, 0.5, -0.15, 0.18, 1.0],
    ];
    for (const [x, y, z, r, h] of offsets) {
      const crystal = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(r, h, 5)),
        mat
      );
      crystal.position.set(x, y, z);
      crystal.rotation.z = x * 0.65;
      target.add(crystal);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  private createBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, h, d)),
      mat
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  }

  private addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ): THREE.Mesh {
    const mesh = this.createBox(w, h, d, x, y, z, mat, false);
    this.group.add(mesh);
    return mesh;
  }
}
