import * as THREE from 'three';
import { Vec3 } from '../engine/types';
import {
  OUTPOST_STATION_NAME,
  SerializedOutpostState,
} from '../gameplay/outpost/OutpostTypes';

function createSignTexture(
  topText: string,
  subText: string,
  accentColor: string,
  bgColor = '#0b1424'
): THREE.Texture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([11, 20, 36, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = accentColor;
    ctx.fillRect(16, 18, 8, 92);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 26px monospace';
    ctx.fillText(topText, 38, 58, 456);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px monospace';
    ctx.fillText(subText, 38, 94, 456);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTerminalScreenTexture(
  title: string,
  lines: string[],
  accent: string
): THREE.Texture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([5, 11, 20, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#050b14';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, 246, 150);

    ctx.fillStyle = accent;
    ctx.fillRect(12, 12, 232, 24);
    ctx.fillStyle = '#04101c';
    ctx.font = '700 13px monospace';
    ctx.fillText(title, 18, 28);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px monospace';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 16, 58 + idx * 24);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Multi-part, walkable 3D Abandoned Research Outpost ("OUTPOST-04 // NOVA-7 RESEARCH")
 * for Chapter 2: The Silent Outpost.
 *
 * Geometry aligns cleanly with OutpostSystem's room bounds and dynamic door colliders:
 * - Exterior: ribbed steel/ceramic bulkheads, snow/ice accumulation drifts, station ID signage,
 *   emergency strobe beacon tower, tilted broken antenna, exterior Power Access Panel,
 *   and external Communication Array with damaged / repaired / transmitting visual states.
 * - Interior: Main Research Corridor, West Power Room (Auxiliary Power Terminal + Sector-B
 *   Sealed Bulkhead), North Research Laboratory (Main Research Terminal + cryo specimens),
 *   and East Communications Room (Comms Console + viewport facing the external dish).
 */
export class SilentOutpostProp {
  public readonly group = new THREE.Group();
  private readonly anchor: Vec3;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  // Animated sliding door panels
  private readonly entranceLeftPanel: THREE.Mesh;
  private readonly entranceRightPanel: THREE.Mesh;
  private readonly labDoorPanel: THREE.Mesh;
  private readonly commsDoorPanel: THREE.Mesh;
  private readonly sectorBDoorPanel: THREE.Mesh;

  private entranceOpenTarget = 0;
  private entranceOpenCurrent = 0;
  private labOpenTarget = 0;
  private labOpenCurrent = 0;
  private commsOpenTarget = 0;
  private commsOpenCurrent = 0;
  private sectorBOpenTarget = 0;
  private sectorBOpenCurrent = 0;

  // Dynamic lighting & emissive materials
  private readonly ceilingLightMat: THREE.MeshStandardMaterial;
  private readonly emergencyBeaconMat: THREE.MeshStandardMaterial;
  private readonly powerPanelLedMat: THREE.MeshStandardMaterial;
  private readonly auxCoreMat: THREE.MeshStandardMaterial;
  private readonly labLockLedMat: THREE.MeshStandardMaterial;
  private readonly commsLockLedMat: THREE.MeshStandardMaterial;
  private readonly sectorBLockLedMat: THREE.MeshStandardMaterial;
  private readonly researchScreenMat: THREE.MeshBasicMaterial;
  private readonly commsScreenMat: THREE.MeshBasicMaterial;
  private readonly sectorBSignMat: THREE.MeshBasicMaterial;

  private readonly sectorBSignSealedTex: THREE.Texture;
  private readonly sectorBSignOpenTex: THREE.Texture;
  private readonly researchTexOff: THREE.Texture;
  private readonly researchTexOn: THREE.Texture;
  private readonly commsTexOff: THREE.Texture;
  private readonly commsTexDamaged: THREE.Texture;
  private readonly commsTexOnline: THREE.Texture;

  // Lightweight interior lights (<= 3 unshadowed point lights for software WebGL stability)
  private readonly corridorLight: THREE.PointLight;
  private readonly labLight: THREE.PointLight;
  private readonly exteriorBeaconLight: THREE.PointLight;

  // External Communication Array dynamic parts
  private readonly arrayDishPivot = new THREE.Group();
  private readonly arrayRingMat: THREE.MeshStandardMaterial;
  private readonly arrayStatusMat: THREE.MeshStandardMaterial;
  private readonly arrayBeamMesh: THREE.Mesh;
  private readonly arrayBeamMat: THREE.MeshBasicMaterial;

  // Exterior blowing snow/ice dust particles
  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;

  private auxPowerOn = false;
  private commsRepaired = false;
  private commsActivated = false;
  private elapsed = 0;

  constructor(anchorX: number, anchorY: number, anchorZ: number, enableShadows: boolean) {
    this.anchor = { x: anchorX, y: anchorY, z: anchorZ };
    this.group.position.set(anchorX, anchorY, anchorZ);

    // --- Shared Materials ---
    const hullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb6c4d4,
        roughness: 0.62,
        metalness: 0.36,
      })
    );
    const darkTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x263244,
        roughness: 0.55,
        metalness: 0.65,
      })
    );
    const interiorWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b485c,
        roughness: 0.72,
        metalness: 0.25,
      })
    );
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.78,
        metalness: 0.42,
      })
    );
    const doorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.45,
        metalness: 0.72,
      })
    );
    const hazardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.5,
        metalness: 0.35,
      })
    );
    const snowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.92,
        metalness: 0.04,
      })
    );
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        roughness: 0.14,
        metalness: 0.1,
      })
    );

    this.ceilingLightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0x991b1b),
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );
    this.emergencyBeaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf87171,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 2.2,
        roughness: 0.2,
      })
    );
    this.powerPanelLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 1.8,
      })
    );
    this.auxCoreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: new THREE.Color(0xb45309),
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );
    this.labLockLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 1.8,
      })
    );
    this.commsLockLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 1.8,
      })
    );
    this.sectorBLockLedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 1.8,
      })
    );

    // Dynamic screen CanvasTextures
    this.researchTexOff = this.trackTex(
      createTerminalScreenTexture(
        'OUTPOST-04 // OFFLINE',
        ['NO AUXILIARY POWER', 'DATABASE LOCKED', 'CHECK WEST POWER ROOM'],
        '#ef4444'
      )
    );
    this.researchTexOn = this.trackTex(
      createTerminalScreenTexture(
        'HELIOS-FOUR ARCHIVE',
        ['AUX POWER: ONLINE', '3 RESEARCH LOGS READY', 'PRESS [F] TO ACCESS'],
        '#38bdf8'
      )
    );
    this.commsTexOff = this.trackTex(
      createTerminalScreenTexture(
        'COMMS RELAY // DARK',
        ['SYSTEM UNPOWERED', 'RESTORE AUX BUS FIRST'],
        '#ef4444'
      )
    );
    this.commsTexDamaged = this.trackTex(
      createTerminalScreenTexture(
        'COMMS ARRAY // FAULT',
        ['EXT DISH: MISALIGNED', 'TRANSCEIVER BURNED', 'REPAIR AT EAST PAD'],
        '#f59e0b'
      )
    );
    this.commsTexOnline = this.trackTex(
      createTerminalScreenTexture(
        '142.8 MHz // ONLINE',
        ['DISH LOCKED: NOMINAL', 'CARRIER ECHO LOGGED', 'SIGNAL ORIGIN: SUB-ICE'],
        '#34d399'
      )
    );

    this.sectorBSignSealedTex = this.trackTex(
      createSignTexture('SECTOR B // SEALED', 'DATA CORE LOCKDOWN', '#ef4444')
    );
    this.sectorBSignOpenTex = this.trackTex(
      createSignTexture('SECTOR B // DRILL SHAFT', 'SUB-GLACIAL ACCESS OPEN', '#38bdf8')
    );
    this.sectorBSignMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: this.sectorBSignSealedTex })
    );

    this.researchScreenMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: this.researchTexOff })
    );
    this.commsScreenMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: this.commsTexOff })
    );

    // =========================================================================
    // 1. FOUNDATION, FLOOR (NOTCHED AROUND SECTOR-B DRILL SHAFT), ROOF & SHELL
    // =========================================================================
    // Notched floor tiles leaving exact 3x3 aperture at local x ∈ [-8, -5], z ∈ [-6, -3]
    this.addBox(14.3, 0.08, 13.6, 2.15, 0.02, 0, floorMat, false, true);
    this.addBox(4.3, 0.08, 9.8, -7.15, 0.02, 1.9, floorMat, false, true);
    this.addBox(1.3, 0.08, 3.0, -8.65, 0.02, -4.5, floorMat, false, true);
    this.addBox(4.3, 0.08, 0.8, -7.15, 0.02, -6.4, floorMat, false, true);

    // Corridor & room floor guide strips
    const guideMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: 0.45,
        roughness: 0.4,
      })
    );
    this.addBox(0.18, 0.02, 7.2, 0, 0.07, 2.4, guideMat, false, false);
    this.addBox(9.2, 0.02, 0.18, -0.8, 0.07, 2.2, guideMat, false, false);

    // Roof slab + ribbed structural rafters
    this.addBox(18.6, 0.45, 13.6, 0, 4.35, 0, hullMat, enableShadows, true);
    this.addBox(19.0, 0.25, 14.0, 0, 4.65, 0, darkTrimMat, enableShadows, true);
    for (let rx = -8; rx <= 8; rx += 4) {
      this.addBox(0.45, 0.22, 13.8, rx, 4.82, 0, hullMat, false, true);
    }

    // Exterior walls matching exact OutpostSystem colliders (height = 4.2)
    // South wall left & right of airlock doorway (x ∈ [-9,-1.4] and [+1.4,+9])
    this.addBox(7.6, 4.2, 0.5, -5.2, 2.1, 6.45, hullMat, enableShadows, true);
    this.addBox(7.6, 4.2, 0.5, 5.2, 2.1, 6.45, hullMat, enableShadows, true);
    // Airlock lintel header above doorway
    this.addBox(3.4, 1.0, 0.72, 0, 3.7, 6.5, darkTrimMat, enableShadows, true);
    // Entrance airlock porch awning
    this.addBox(4.2, 0.26, 1.4, 0, 3.45, 7.15, darkTrimMat, enableShadows, true);
    this.addBox(0.32, 3.4, 0.32, -1.85, 1.7, 7.65, darkTrimMat, enableShadows, true);
    this.addBox(0.32, 3.4, 0.32, 1.85, 1.7, 7.65, darkTrimMat, enableShadows, true);

    // North exterior wall
    this.addBox(18.4, 4.2, 0.5, 0, 2.1, -6.45, hullMat, enableShadows, true);
    // West exterior wall
    this.addBox(0.5, 4.2, 13.2, -8.95, 2.1, 0, hullMat, enableShadows, true);
    // East exterior wall — split with reinforced window overlooking external Comms Array!
    this.addBox(0.5, 4.2, 6.0, 8.95, 2.1, -3.5, hullMat, enableShadows, true);
    this.addBox(0.5, 4.2, 2.8, 8.95, 2.1, 5.1, hullMat, enableShadows, true);
    this.addBox(0.5, 1.2, 4.4, 8.95, 0.6, 1.7, hullMat, enableShadows, true);
    this.addBox(0.5, 1.2, 4.4, 8.95, 3.6, 1.7, hullMat, enableShadows, true);
    this.addBox(0.12, 1.8, 4.3, 8.95, 2.1, 1.7, glassMat, false, false);

    // Exterior corner structural buttresses
    const corners: Array<[number, number]> = [
      [-9.05, -6.55],
      [9.05, -6.55],
      [-9.05, 6.55],
      [9.05, 6.55],
    ];
    for (const [cx, cz] of corners) {
      this.addBox(0.75, 4.6, 0.75, cx, 2.3, cz, darkTrimMat, enableShadows, true);
    }

    // Station Nameplate Signage above South Airlock
    const signTex = this.trackTex(
      createSignTexture(
        OUTPOST_STATION_NAME,
        'HELIOS-FOUR SURVEY FACILITY · SECTOR NORTH',
        '#f59e0b'
      )
    );
    const signMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    const signGeo = this.trackGeo(new THREE.PlaneGeometry(4.6, 1.05));
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(0, 4.08, 7.02);
    this.group.add(signMesh);

    // Exterior Snow & Ice Accumulation Drifts along walls
    const drifts: Array<[number, number, number, number, number, number]> = [
      [-6.8, 0.35, 7.2, 3.4, 0.7, 1.3],
      [6.4, 0.28, 7.1, 2.8, 0.55, 1.1],
      [-9.6, 0.42, 2.2, 1.3, 0.85, 4.5],
      [-9.5, 0.36, -4.1, 1.2, 0.72, 3.6],
      [2.5, 0.4, -7.1, 5.2, 0.8, 1.3],
      [-5.2, 0.34, -7.1, 4.0, 0.68, 1.2],
      [9.6, 0.32, -4.6, 1.2, 0.65, 3.2],
    ];
    for (const [x, y, z, w, h, d] of drifts) {
      this.addBox(w, h, d, x, y, z, snowMat, false, true);
    }

    // =========================================================================
    // 2. ROOF EMERGENCY BEACON TOWER & BROKEN EXTERIOR ANTENNA
    // =========================================================================
    this.addBox(0.6, 3.2, 0.6, -6.5, 6.2, 4.4, darkTrimMat, enableShadows, true);
    this.addBox(1.1, 0.25, 1.1, -6.5, 4.85, 4.4, hazardMat, false, true);
    const beaconBulbGeo = this.trackGeo(new THREE.SphereGeometry(0.32, 12, 10));
    const beaconBulb = new THREE.Mesh(beaconBulbGeo, this.emergencyBeaconMat);
    beaconBulb.position.set(-6.5, 8.0, 4.4);
    this.group.add(beaconBulb);

    this.exteriorBeaconLight = new THREE.PointLight(0xef4444, 5.5, 22, 1.6);
    this.exteriorBeaconLight.position.set(-6.5, 8.3, 4.4);
    this.group.add(this.exteriorBeaconLight);

    // Broken tilted rooftop sensor mast
    const mastGroup = new THREE.Group();
    mastGroup.position.set(5.4, 4.8, -3.5);
    mastGroup.rotation.set(0.24, 0.3, -0.32);
    const mastPoleGeo = this.trackGeo(new THREE.CylinderGeometry(0.1, 0.16, 4.2, 8));
    const mastPole = new THREE.Mesh(mastPoleGeo, darkTrimMat);
    mastPole.position.y = 2.1;
    mastGroup.add(mastPole);
    const crossGeo = this.trackGeo(new THREE.BoxGeometry(2.2, 0.1, 0.12));
    const crossBar = new THREE.Mesh(crossGeo, hullMat);
    crossBar.position.y = 3.4;
    mastGroup.add(crossBar);
    this.group.add(mastGroup);

    // =========================================================================
    // 3. INTERIOR PARTITIONS, WORKING SLIDING DOORS & UNLOCKABLE SECTOR-B BULKHEAD
    // =========================================================================
    // Sector-B bulkhead jamb walls flanking doorway x ∈ [-8.0, -5.0]
    this.addBox(1.0, 4.2, 0.36, -8.5, 2.1, -1.5, interiorWallMat, false, true);
    this.addBox(1.4, 4.2, 0.36, -4.3, 2.1, -1.5, interiorWallMat, false, true);
    this.addBox(3.4, 1.0, 0.44, -6.5, 3.7, -1.5, darkTrimMat, false, true);
    this.addBox(0.36, 4.2, 5.0, -3.6, 2.1, -4.0, interiorWallMat, false, true);

    // Sector-B sliding heavy blast door & keypad console on right jamb
    this.sectorBDoorPanel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.0, 3.2, 0.24)),
      doorMat
    );
    this.sectorBDoorPanel.position.set(-6.5, 1.6, -1.5);
    this.group.add(this.sectorBDoorPanel);

    // Keypad terminal box at (-4.5, 0.7, -1.1)
    this.addBox(0.55, 1.4, 0.45, -4.5, 0.7, -1.1, darkTrimMat, false, true);
    this.addBox(0.34, 0.28, 0.12, -4.5, 1.25, -0.84, this.sectorBLockLedMat, false, false);

    const sealedSignMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(2.7, 0.65)),
      this.sectorBSignMat
    );
    sealedSignMesh.position.set(-6.5, 3.66, -1.24);
    this.group.add(sealedSignMesh);

    // Research Lab south partition wall (z = -1.5, doorway x ∈ [-1.4, +1.4])
    this.addBox(2.2, 4.2, 0.34, -2.5, 2.1, -1.5, interiorWallMat, false, true);
    this.addBox(7.6, 4.2, 0.34, 5.2, 2.1, -1.5, interiorWallMat, false, true);
    this.addBox(3.0, 1.1, 0.42, 0, 3.65, -1.5, darkTrimMat, false, true);

    // Power Room east divider (x = -3.6, wide open 3.2m archway z ∈ [0.6, 3.8])
    this.addBox(0.34, 4.2, 2.1, -3.6, 2.1, -0.45, interiorWallMat, false, true);
    this.addBox(0.34, 4.2, 2.7, -3.6, 2.1, 5.15, interiorWallMat, false, true);
    this.addBox(0.42, 1.0, 3.4, -3.6, 3.7, 2.2, darkTrimMat, false, true);

    // Comms Room west partition (x = +3.6, doorway z ∈ [1.0, 3.6])
    this.addBox(0.34, 4.2, 2.5, 3.6, 2.1, -0.25, interiorWallMat, false, true);
    this.addBox(0.34, 4.2, 2.9, 3.6, 2.1, 5.05, interiorWallMat, false, true);
    this.addBox(0.42, 1.1, 2.8, 3.6, 3.65, 2.3, darkTrimMat, false, true);

    // Sliding Door Panels
    const entrancePanelGeo = this.trackGeo(new THREE.BoxGeometry(1.42, 3.1, 0.2));
    this.entranceLeftPanel = new THREE.Mesh(entrancePanelGeo, doorMat);
    this.entranceLeftPanel.position.set(-0.71, 1.55, 6.45);
    this.group.add(this.entranceLeftPanel);

    this.entranceRightPanel = new THREE.Mesh(entrancePanelGeo, doorMat);
    this.entranceRightPanel.position.set(0.71, 1.55, 6.45);
    this.group.add(this.entranceRightPanel);

    this.labDoorPanel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.8, 3.1, 0.2)),
      doorMat
    );
    this.labDoorPanel.position.set(0, 1.55, -1.5);
    this.group.add(this.labDoorPanel);

    this.commsDoorPanel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.2, 3.1, 2.6)),
      doorMat
    );
    this.commsDoorPanel.position.set(3.6, 1.55, 2.3);
    this.group.add(this.commsDoorPanel);

    // Door Lock Status LEDs
    this.addBox(0.22, 0.36, 0.1, 1.65, 1.65, -1.28, this.labLockLedMat, false, false);
    this.addBox(0.1, 0.36, 0.22, 3.38, 1.65, 3.85, this.commsLockLedMat, false, false);

    // =========================================================================
    // 4. EXTERIOR POWER ACCESS PANEL & INTERIOR AUXILIARY POWER TERMINAL
    // =========================================================================
    // Exterior Power Access Panel at (4.8, 1.15, 6.85)
    this.addBox(1.1, 1.5, 0.36, 4.8, 1.15, 6.82, darkTrimMat, enableShadows, true);
    this.addBox(0.9, 0.14, 0.4, 4.8, 1.85, 6.84, hazardMat, false, false);
    this.addBox(0.26, 0.26, 0.12, 4.8, 1.45, 7.02, this.powerPanelLedMat, false, false);

    // West Power Room — Auxiliary Power Terminal at (-6.8, 1.15, 2.2)
    this.addBox(1.4, 2.2, 2.4, -7.6, 1.1, 2.2, darkTrimMat, false, true);
    const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 1.7, 10));
    const capA = new THREE.Mesh(capGeo, this.auxCoreMat);
    capA.position.set(-6.85, 1.25, 1.55);
    this.group.add(capA);
    const capB = new THREE.Mesh(capGeo, this.auxCoreMat);
    capB.position.set(-6.85, 1.25, 2.85);
    this.group.add(capB);
    this.addBox(0.85, 1.1, 0.9, -6.8, 0.55, 2.2, hullMat, false, true);

    // =========================================================================
    // 5. RESEARCH LABORATORY FURNISHINGS & MAIN RESEARCH TERMINAL
    // =========================================================================
    // Main Research Terminal desk at (0, 0, -5.2)
    this.addBox(2.8, 1.0, 1.1, 0, 0.5, -5.3, darkTrimMat, false, true);
    this.addBox(2.2, 1.25, 0.18, 0, 1.65, -5.6, darkTrimMat, false, false);
    const researchScreenMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.96, 1.04)),
      this.researchScreenMat
    );
    researchScreenMesh.position.set(0, 1.65, -5.49);
    this.group.add(researchScreenMesh);

    // Cryo-specimen containment cylinders & lab benches (east side of Lab)
    const cryoCrystalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: 0.95,
        roughness: 0.2,
      })
    );
    for (const sx of [3.4, 5.4, 7.2]) {
      this.addBox(1.1, 0.8, 1.1, sx, 0.4, -5.1, darkTrimMat, false, true);
      const cyl = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.65, 12)),
        glassMat
      );
      cyl.position.set(sx, 1.62, -5.1);
      this.group.add(cyl);
      const core = new THREE.Mesh(
        this.trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
        cryoCrystalMat
      );
      core.position.set(sx, 1.58, -5.1);
      this.group.add(core);
      this.addBox(1.0, 0.2, 1.0, sx, 2.52, -5.1, darkTrimMat, false, false);
    }

    // Lab side workbench
    this.addBox(2.4, 0.92, 1.0, -2.0, 0.46, -5.2, hullMat, false, true);

    // =========================================================================
    // 6. COMMUNICATIONS ROOM CONSOLE
    // =========================================================================
    this.addBox(1.3, 1.0, 2.6, 7.3, 0.5, 2.3, darkTrimMat, false, true);
    this.addBox(0.2, 1.15, 2.1, 7.65, 1.55, 2.3, darkTrimMat, false, false);
    const commsScreenMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.9, 0.98)),
      this.commsScreenMat
    );
    commsScreenMesh.rotation.y = -Math.PI / 2;
    commsScreenMesh.position.set(7.53, 1.55, 2.3);
    this.group.add(commsScreenMesh);

    // =========================================================================
    // 7. INTERIOR CEILING LIGHTS (SWITCH FROM EMERGENCY RED -> FULL WHITE/CYAN)
    // =========================================================================
    const fixturePositions: Array<[number, number]> = [
      [0, 2.4],
      [-6.2, 2.4],
      [0.4, -3.8],
      [5.4, -3.8],
      [6.2, 2.3],
    ];
    for (const [fx, fz] of fixturePositions) {
      this.addBox(1.8, 0.1, 0.42, fx, 4.08, fz, this.ceilingLightMat, false, false);
    }

    this.corridorLight = new THREE.PointLight(0xef4444, 2.2, 22, 1.5);
    this.corridorLight.position.set(0, 3.6, 0.2);
    this.group.add(this.corridorLight);

    this.labLight = new THREE.PointLight(0xef4444, 1.4, 15, 1.6);
    this.labLight.position.set(2.2, 3.6, -3.8);
    if (enableShadows) {
      this.group.add(this.labLight);
    }

    // =========================================================================
    // 8. EXTERNAL COMMUNICATION ARRAY (EAST PAD: localX = 12.2, localZ = -1.0)
    // =========================================================================
    const arrayGroup = new THREE.Group();
    arrayGroup.position.set(12.2, 0, -1.0);
    this.group.add(arrayGroup);

    // Reinforced octagonal pedestal + control terminal box facing west
    const pedMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.3, 1.55, 0.85, 8)),
      darkTrimMat
    );
    pedMesh.position.y = 0.42;
    pedMesh.castShadow = enableShadows;
    pedMesh.receiveShadow = true;
    arrayGroup.add(pedMesh);

    const pylonMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 2.3, 8)),
      hullMat
    );
    pylonMesh.position.y = 1.9;
    pylonMesh.castShadow = enableShadows;
    arrayGroup.add(pylonMesh);

    // Control console pedestal on west side of array (local x = 10.7 in station coords)
    const consoleBox = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.7, 1.25, 0.9)),
      darkTrimMat
    );
    consoleBox.position.set(-1.5, 0.62, 0);
    arrayGroup.add(consoleBox);

    this.arrayStatusMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 2.0,
      })
    );
    const consoleLed = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.55)),
      this.arrayStatusMat
    );
    consoleLed.position.set(-1.86, 1.0, 0);
    arrayGroup.add(consoleLed);

    // Parabolic dish pivot (tilts damaged vs upright aligned!)
    this.arrayDishPivot.position.set(0, 3.1, 0);
    arrayGroup.add(this.arrayDishPivot);

    const dishMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(2.15, 0.45, 0.72, 16, 1, true)),
      hullMat
    );
    dishMesh.material = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.4,
        metalness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    dishMesh.position.y = 0.36;
    this.arrayDishPivot.add(dishMesh);

    this.arrayRingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xb91c1c),
        emissiveIntensity: 1.2,
        roughness: 0.25,
      })
    );
    const dishRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(2.15, 0.08, 8, 24)),
      this.arrayRingMat
    );
    dishRing.rotation.x = Math.PI / 2;
    dishRing.position.y = 0.72;
    this.arrayDishPivot.add(dishRing);

    const feedMast = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 1.7, 8)),
      darkTrimMat
    );
    feedMast.position.y = 0.95;
    this.arrayDishPivot.add(feedMast);

    const feedTip = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
      this.arrayRingMat
    );
    feedTip.position.y = 1.85;
    this.arrayDishPivot.add(feedTip);

    // Active transmission vertical sky beam (hidden until activated)
    this.arrayBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    this.arrayBeamMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.18, 0.65, 42, 10, 1, true)),
      this.arrayBeamMat
    );
    this.arrayBeamMesh.position.y = 22.5;
    this.arrayBeamMesh.visible = false;
    this.arrayDishPivot.add(this.arrayBeamMesh);

    // Default damaged dish angle
    this.arrayDishPivot.rotation.set(0.58, 0.2, -0.45);

    // =========================================================================
    // 9. BLOWING ARCTIC ICE DUST PARTICLES AROUND STATION EXTERIOR
    // =========================================================================
    const particleCount = 90;
    this.snowPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 34;
      this.snowPositions[i * 3 + 1] = 0.4 + Math.random() * 7.5;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const snowGeo = this.trackGeo(new THREE.BufferGeometry());
    snowGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.snowPositions, 3)
    );
    const snowPointMat = this.trackMat(
      new THREE.PointsMaterial({
        color: 0xe0f2fe,
        size: 0.14,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      })
    );
    this.snowPoints = new THREE.Points(snowGeo, snowPointMat);
    this.group.add(this.snowPoints);
  }

  public getWorldPosition(): Vec3 {
    return { ...this.anchor };
  }

  public applyState(state: SerializedOutpostState): void {
    this.entranceOpenTarget = state.entranceDoorOpen ? 1 : 0;
    this.labOpenTarget = state.labDoorOpen ? 1 : 0;
    this.commsOpenTarget = state.commsDoorOpen ? 1 : 0;
    this.sectorBOpenTarget =
      state.sectorBUnlocked && state.sectorBDoorOpen ? 1 : 0;

    if (state.sectorBUnlocked) {
      this.sectorBLockLedMat.color.setHex(0x34d399);
      this.sectorBLockLedMat.emissive.setHex(0x10b981);
      if (this.sectorBSignMat.map !== this.sectorBSignOpenTex) {
        this.sectorBSignMat.map = this.sectorBSignOpenTex;
        this.sectorBSignMat.needsUpdate = true;
      }
    } else if (state.sectorBDataCoreInserted) {
      this.sectorBLockLedMat.color.setHex(0xf59e0b);
      this.sectorBLockLedMat.emissive.setHex(0xd97706);
    } else {
      this.sectorBLockLedMat.color.setHex(0xef4444);
      this.sectorBLockLedMat.emissive.setHex(0xef4444);
      if (this.sectorBSignMat.map !== this.sectorBSignSealedTex) {
        this.sectorBSignMat.map = this.sectorBSignSealedTex;
        this.sectorBSignMat.needsUpdate = true;
      }
    }

    this.auxPowerOn = state.auxiliaryPowerRestored;
    this.commsRepaired = state.commsArrayRepaired;
    this.commsActivated = state.commsArrayActivated;

    if (this.auxPowerOn) {
      this.ceilingLightMat.color.setHex(0xe0f2fe);
      this.ceilingLightMat.emissive.setHex(0xbae6fd);
      this.ceilingLightMat.emissiveIntensity = 1.65;

      this.corridorLight.color.setHex(0xdbeafe);
      this.corridorLight.intensity = 6.2;
      this.labLight.color.setHex(0xbae6fd);
      this.labLight.intensity = 6.0;

      this.powerPanelLedMat.color.setHex(0x34d399);
      this.powerPanelLedMat.emissive.setHex(0x10b981);

      this.auxCoreMat.color.setHex(0x38bdf8);
      this.auxCoreMat.emissive.setHex(0x0284c7);
      this.auxCoreMat.emissiveIntensity = 2.1;

      this.labLockLedMat.color.setHex(0x34d399);
      this.labLockLedMat.emissive.setHex(0x10b981);
      this.commsLockLedMat.color.setHex(0x34d399);
      this.commsLockLedMat.emissive.setHex(0x10b981);

      this.researchScreenMat.map = this.researchTexOn;
      this.researchScreenMat.needsUpdate = true;

      this.commsScreenMat.map = this.commsRepaired
        ? this.commsTexOnline
        : this.commsTexDamaged;
      this.commsScreenMat.needsUpdate = true;
    } else {
      this.ceilingLightMat.color.setHex(0xef4444);
      this.ceilingLightMat.emissive.setHex(0x7f1d1d);
      this.ceilingLightMat.emissiveIntensity = 0.7;

      this.corridorLight.color.setHex(0xef4444);
      this.corridorLight.intensity = 2.0;
      this.labLight.color.setHex(0x991b1b);
      this.labLight.intensity = 1.2;

      this.powerPanelLedMat.color.setHex(0xef4444);
      this.powerPanelLedMat.emissive.setHex(0xef4444);

      this.auxCoreMat.color.setHex(0xf59e0b);
      this.auxCoreMat.emissive.setHex(0x78350f);
      this.auxCoreMat.emissiveIntensity = 0.65;

      this.labLockLedMat.color.setHex(0xef4444);
      this.labLockLedMat.emissive.setHex(0xef4444);
      this.commsLockLedMat.color.setHex(0xef4444);
      this.commsLockLedMat.emissive.setHex(0xef4444);

      this.researchScreenMat.map = this.researchTexOff;
      this.researchScreenMat.needsUpdate = true;

      this.commsScreenMat.map = this.commsTexOff;
      this.commsScreenMat.needsUpdate = true;
    }

    if (this.commsActivated) {
      this.arrayRingMat.color.setHex(0x38bdf8);
      this.arrayRingMat.emissive.setHex(0x0ea5e9);
      this.arrayRingMat.emissiveIntensity = 2.4;
      this.arrayStatusMat.color.setHex(0x38bdf8);
      this.arrayStatusMat.emissive.setHex(0x0ea5e9);
      this.arrayBeamMesh.visible = true;
    } else if (this.commsRepaired) {
      this.arrayRingMat.color.setHex(0x34d399);
      this.arrayRingMat.emissive.setHex(0x10b981);
      this.arrayRingMat.emissiveIntensity = 1.8;
      this.arrayStatusMat.color.setHex(0x34d399);
      this.arrayStatusMat.emissive.setHex(0x10b981);
      this.arrayBeamMesh.visible = false;
    } else {
      this.arrayRingMat.color.setHex(0xef4444);
      this.arrayRingMat.emissive.setHex(0xb91c1c);
      this.arrayRingMat.emissiveIntensity = 1.1;
      this.arrayStatusMat.color.setHex(0xef4444);
      this.arrayStatusMat.emissive.setHex(0xef4444);
      this.arrayBeamMesh.visible = false;
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    const smooth = Math.min(1, dt * 6.5);

    // Smooth hydraulic sliding doors
    this.entranceOpenCurrent +=
      (this.entranceOpenTarget - this.entranceOpenCurrent) * smooth;
    this.entranceLeftPanel.position.x = -0.71 - this.entranceOpenCurrent * 1.32;
    this.entranceRightPanel.position.x = 0.71 + this.entranceOpenCurrent * 1.32;

    this.labOpenCurrent += (this.labOpenTarget - this.labOpenCurrent) * smooth;
    this.labDoorPanel.position.x = -this.labOpenCurrent * 2.55;

    this.commsOpenCurrent +=
      (this.commsOpenTarget - this.commsOpenCurrent) * smooth;
    this.commsDoorPanel.position.z = 2.3 - this.commsOpenCurrent * 2.45;

    this.sectorBOpenCurrent +=
      (this.sectorBOpenTarget - this.sectorBOpenCurrent) * smooth;
    this.sectorBDoorPanel.position.x = -6.5 + this.sectorBOpenCurrent * 2.85;

    // Pulsing rooftop emergency beacon (red before power, amber-cyan steady pulse after power)
    const strobe = 0.5 + 0.5 * Math.sin(this.elapsed * (this.auxPowerOn ? 2.4 : 4.2));
    if (this.auxPowerOn) {
      this.emergencyBeaconMat.color.setHex(0x38bdf8);
      this.emergencyBeaconMat.emissive.setHex(0x0284c7);
      this.emergencyBeaconMat.emissiveIntensity = 1.4 + strobe * 1.2;
      this.exteriorBeaconLight.color.setHex(0x38bdf8);
      this.exteriorBeaconLight.intensity = 3.5 + strobe * 2.2;
    } else {
      this.emergencyBeaconMat.color.setHex(0xf87171);
      this.emergencyBeaconMat.emissive.setHex(0xef4444);
      this.emergencyBeaconMat.emissiveIntensity = 0.6 + strobe * 2.6;
      this.exteriorBeaconLight.color.setHex(0xef4444);
      this.exteriorBeaconLight.intensity = 1.2 + strobe * 5.2;
    }

    // Communication Array dish alignment & transmission beam pulse
    if (this.commsRepaired) {
      const targetRotX = -0.22;
      const targetRotZ = 0.0;
      const targetRotY = this.commsActivated
        ? Math.sin(this.elapsed * 0.45) * 0.35
        : Math.sin(this.elapsed * 0.25) * 0.12;
      this.arrayDishPivot.rotation.x +=
        (targetRotX - this.arrayDishPivot.rotation.x) * Math.min(1, dt * 3.0);
      this.arrayDishPivot.rotation.z +=
        (targetRotZ - this.arrayDishPivot.rotation.z) * Math.min(1, dt * 3.0);
      this.arrayDishPivot.rotation.y +=
        (targetRotY - this.arrayDishPivot.rotation.y) * Math.min(1, dt * 2.0);
    } else {
      // Damaged tilted slump with faint fault jitter
      this.arrayDishPivot.rotation.x = 0.58;
      this.arrayDishPivot.rotation.z = -0.45;
      this.arrayRingMat.emissiveIntensity =
        0.5 + 0.8 * Math.abs(Math.sin(this.elapsed * 6.5));
    }

    if (this.commsActivated) {
      this.arrayBeamMat.opacity = 0.22 + 0.14 * Math.sin(this.elapsed * 4.5);
    }

    // Blowing arctic snow/ice dust around station exterior
    const attr = this.snowPoints.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    for (let i = 0; i < this.snowPositions.length; i += 3) {
      this.snowPositions[i] += dt * 1.45;
      this.snowPositions[i + 1] -= dt * 0.28;
      this.snowPositions[i + 2] += dt * 0.42;
      if (this.snowPositions[i] > 17) this.snowPositions[i] = -17;
      if (this.snowPositions[i + 1] < 0.2) this.snowPositions[i + 1] = 7.8;
      if (this.snowPositions[i + 2] > 14) this.snowPositions[i + 2] = -14;
    }
    attr.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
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

  private addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, h, d)),
      mat
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    this.group.add(mesh);
    return mesh;
  }
}
